//! A games database read from a RIF file (RenjuNet's XML format, plain or
//! gzip-compressed) that the user opens: its games searched by players,
//! tournament, year, rule and result, and by position, with the moves
//! played next in that position and the players of the games found.
//! Wasm-compatible; the file is read by
//! the host and handed over as bytes.

mod position;
mod rif;

use std::collections::{HashMap, HashSet};
use std::ops::RangeInclusive;

use quintet::board::Point;
use serde::{Deserialize, Serialize};

use crate::game::Game;
use crate::protocol::PointDto;
use position::{Hashes, PositionIndex};
use rif::{RifGame, RifRule};

const SIZE: u8 = 15;
const POINTS: usize = SIZE as usize * SIZE as usize;
/// The page of games or players given when a query asks for none.
const DEFAULT_PAGE: usize = 100;

fn point_code(p: Point) -> u8 {
    p.x() * SIZE + p.y()
}

fn code_point(code: u8) -> Point {
    Point::new(code / SIZE, code % SIZE).expect("point code on board")
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum GameResult {
    Black,
    White,
    Draw,
    Unknown,
}

struct Player {
    /// `Name Surname`.
    display: String,
    /// What a player query is looked for in: both orders of the names and
    /// the native name, lowercased.
    search: String,
    /// What a suggestion is looked for in: `search` without the country.
    names: String,
    /// The country's abbreviation, or empty.
    country: String,
    /// The games played.
    games: usize,
}

impl Player {
    fn new(p: rif::RifPlayer, country: String) -> Self {
        let display = format!("{} {}", p.name, p.surname).trim().to_string();
        let mut names = format!("{display}\n{} {}", p.surname, p.name);
        if !p.native_name.is_empty() {
            names.push('\n');
            names.push_str(&p.native_name);
        }
        let names = names.to_lowercase();
        let search = if country.is_empty() {
            names.clone()
        } else {
            format!("{names}\n{}", country.to_lowercase())
        };
        Self {
            display,
            search,
            names,
            country,
            games: 0,
        }
    }
}

struct Tournament {
    name: String,
    search: String,
    year: u16,
    /// `YYYY-MM-DD`, or empty.
    start: String,
    /// The games played.
    games: usize,
}

impl Tournament {
    /// When it was played: its start date, or its year, or empty.
    fn date(&self) -> String {
        if !self.start.is_empty() {
            self.start.clone()
        } else if self.year > 0 {
            self.year.to_string()
        } else {
            String::new()
        }
    }
}

pub struct Database {
    date: String,
    players: HashMap<u32, Player>,
    tournaments: HashMap<u32, Tournament>,
    rules: Vec<RifRule>,
    openings: HashMap<u32, String>,
    games: Vec<RifGame>,
    moves: Vec<u8>,
    /// The games, newest first: the order of every result.
    order: Vec<u32>,
    /// Each game's place in `order`.
    rank: Vec<u32>,
    index: PositionIndex,
    truncated: usize,
    skipped: usize,
}

/// What the database holds, once opened.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseInfoDto {
    /// The file's own date.
    pub date: String,
    pub games: usize,
    pub players: usize,
    pub tournaments: usize,
    /// The positions indexed, every game's after each of its moves.
    pub positions: usize,
    /// Games cut short at a point played twice.
    pub truncated: usize,
    /// Games left out: without an id, or with moves that are not moves.
    pub skipped: usize,
    pub rules: Vec<DatabaseRuleDto>,
    /// The years games were played in, oldest first.
    pub years: Vec<u16>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseRuleDto {
    pub id: u32,
    pub name: String,
    /// RenjuNet's: 1 for Renju's opening rules, 2 for Gomoku's.
    pub category: u32,
    pub games: usize,
}

/// A search: every condition given must hold; an empty one always does.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct DatabaseQueryDto {
    /// The games that reach this position, in any order of moves and any
    /// orientation of the board.
    pub position: Option<Vec<PointDto>>,
    /// Players who each played the game, in either colour.
    pub player_ids: Vec<u32>,
    /// Players who each played the game with Black.
    pub black_ids: Vec<u32>,
    /// Players who each played the game with White.
    pub white_ids: Vec<u32>,
    /// Any of these tournaments; empty for any.
    pub tournament_ids: Vec<u32>,
    /// Words each found in a player's or the tournament's name, in any case.
    pub keywords: Vec<String>,
    /// The years of the game's tournament, both included.
    pub year_from: Option<u16>,
    pub year_to: Option<u16>,
    /// Any of these rules; empty for any rule.
    pub rules: Vec<u32>,
    /// Any of these results; empty for any.
    pub results: Vec<GameResult>,
    /// The page of games wanted: [`DEFAULT_PAGE`] games for a `limit` of 0.
    pub offset: usize,
    pub limit: usize,
    /// The page of players wanted, as the games'.
    pub player_offset: usize,
    pub player_limit: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseSearchDto {
    /// The games found.
    pub total: usize,
    pub black_wins: usize,
    pub white_wins: usize,
    pub draws: usize,
    /// The page asked for, newest first.
    pub games: Vec<DatabaseGameRowDto>,
    /// With a position: the moves played next in it, most played first,
    /// in the position's orientation.
    pub next_moves: Vec<DatabaseNextMoveDto>,
    /// With a position: the games found that end in it.
    pub ended: usize,
    /// The players of the games found.
    pub player_total: usize,
    /// The page of players asked for, the most games first.
    pub players: Vec<DatabasePlayerStatsDto>,
}

/// A player's games among those found.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabasePlayerStatsDto {
    pub id: u32,
    pub name: String,
    /// The country's abbreviation, or empty.
    pub country: String,
    pub games: usize,
    /// The games played with Black.
    pub black: DatabaseScoreDto,
    /// The games played with White.
    pub white: DatabaseScoreDto,
}

/// A player's results with one colour. The games whose result is unknown
/// are in `games` only.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseScoreDto {
    pub games: usize,
    pub wins: usize,
    pub draws: usize,
    pub losses: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseNextMoveDto {
    pub point: PointDto,
    pub games: usize,
    pub black_wins: usize,
    pub white_wins: usize,
    pub draws: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseGameRowDto {
    /// The game's place in the database, to ask for it.
    pub index: u32,
    /// RenjuNet's id.
    pub id: u32,
    pub black: String,
    pub white: String,
    pub tournament: String,
    pub round: String,
    /// The tournament's start date, or its year.
    pub date: String,
    pub rule: String,
    pub result: GameResult,
    pub moves: usize,
    /// With a position: the move this game played next in it, in the
    /// position's orientation.
    pub next: Option<PointDto>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SuggestionKind {
    Player,
    Event,
}

/// A player or a tournament whose name holds what was typed.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseSuggestionDto {
    pub kind: SuggestionKind,
    pub id: u32,
    pub name: String,
    /// A player's country (its abbreviation), or a tournament's year.
    pub detail: String,
    pub games: usize,
}

/// One game, its moves ready for the board.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseGameDto {
    /// Its row, with `next` in the game's own orientation.
    pub row: DatabaseGameRowDto,
    /// What the game is called on screen.
    pub label: String,
    /// Its moves, in the game's own orientation as recorded; up to its
    /// first illegal move, if it has one.
    pub moves: Vec<PointDto>,
    /// Where to show it: the ply of the position asked with, if the game
    /// reaches it in any orientation, else the end.
    pub ply: usize,
    /// The first illegal move's number, when the moves stop before it.
    pub illegal_at: Option<usize>,
    pub opening: String,
    /// RenjuNet's `alt`: the 5th moves offered, or their number.
    pub alt: String,
    /// RenjuNet's `swap`: the swaps of the opening.
    pub swap: String,
    /// The time used, in minutes.
    pub black_time: Option<u16>,
    pub white_time: Option<u16>,
    pub info: String,
}

impl Database {
    /// Reads a RIF file's bytes, gzip-compressed or not.
    pub fn load(bytes: &[u8]) -> Result<Self, String> {
        let xml = rif::decompress(bytes)?;
        let parsed = rif::parse(&String::from_utf8_lossy(&xml))?;
        drop(xml);
        Ok(Self::from_rif(parsed))
    }

    fn from_rif(r: rif::Rif) -> Self {
        let mut players: HashMap<u32, Player> = r
            .players
            .into_iter()
            .map(|(id, p)| {
                let country = r.countries.get(&p.country).cloned().unwrap_or_default();
                (id, Player::new(p, country))
            })
            .collect();
        let mut tournaments: HashMap<u32, Tournament> = r
            .tournaments
            .into_iter()
            .map(|(id, t)| {
                let tournament = Tournament {
                    search: t.name.to_lowercase(),
                    name: t.name,
                    year: t.year,
                    start: t.start,
                    games: 0,
                };
                (id, tournament)
            })
            .collect();
        let games = r.games;
        for g in &games {
            for id in [g.black, g.white] {
                if let Some(p) = players.get_mut(&id) {
                    p.games += 1;
                }
            }
            if let Some(t) = tournaments.get_mut(&g.tournament) {
                t.games += 1;
            }
        }
        let date = |g: &RifGame| {
            tournaments
                .get(&g.tournament)
                .map_or((0, ""), |t| (t.year, t.start.as_str()))
        };
        let mut order: Vec<u32> = (0..games.len() as u32).collect();
        order.sort_by(|&a, &b| {
            let (ga, gb) = (&games[a as usize], &games[b as usize]);
            date(gb).cmp(&date(ga)).then(gb.id.cmp(&ga.id))
        });
        let mut rank = vec![0; games.len()];
        for (i, &g) in order.iter().enumerate() {
            rank[g as usize] = i as u32;
        }
        let moves = r.moves;
        let index = PositionIndex::build(games.iter().map(|g| moves_of(&moves, g)));
        Self {
            date: r.date,
            players,
            tournaments,
            rules: r.rules,
            openings: r.openings,
            games,
            moves,
            order,
            rank,
            index,
            truncated: r.truncated,
            skipped: r.skipped,
        }
    }

    pub fn info(&self) -> DatabaseInfoDto {
        let mut counts: HashMap<u32, usize> = HashMap::new();
        for g in &self.games {
            *counts.entry(g.rule).or_default() += 1;
        }
        let mut years: Vec<u16> = self
            .tournaments
            .values()
            .filter(|t| t.games > 0 && t.year > 0)
            .map(|t| t.year)
            .collect();
        years.sort_unstable();
        years.dedup();
        DatabaseInfoDto {
            date: self.date.clone(),
            games: self.games.len(),
            players: self.players.len(),
            tournaments: self.tournaments.len(),
            positions: self.index.len(),
            truncated: self.truncated,
            skipped: self.skipped,
            rules: self
                .rules
                .iter()
                .map(|r| DatabaseRuleDto {
                    id: r.id,
                    name: r.name.clone(),
                    category: r.category,
                    games: counts.get(&r.id).copied().unwrap_or(0),
                })
                .collect(),
            years,
        }
    }

    /// Up to `limit` players and up to `limit` tournaments whose names
    /// hold `text`: the players, those whose names start with it first,
    /// then those with a word that does, each most played first; then the
    /// tournaments, newest first.
    pub fn suggest(&self, text: &str, limit: usize) -> Vec<DatabaseSuggestionDto> {
        let text = text.trim().to_lowercase();
        if text.is_empty() {
            return vec![];
        }
        let mut players: Vec<(u8, u32, &Player)> = self
            .players
            .iter()
            .filter(|(_, p)| p.games > 0)
            .filter_map(|(&id, p)| Some((match_rank(&p.names, &text)?, id, p)))
            .collect();
        players.sort_by(|(ra, ia, a), (rb, ib, b)| {
            ra.cmp(rb)
                .then(b.games.cmp(&a.games))
                .then(a.display.cmp(&b.display))
                .then(ia.cmp(ib))
        });
        let mut tournaments: Vec<(u32, &Tournament)> = self
            .tournaments
            .iter()
            .filter(|(_, t)| t.games > 0 && t.search.contains(&text))
            .map(|(&id, t)| (id, t))
            .collect();
        tournaments.sort_by(|(ia, a), (ib, b)| {
            (b.year, &b.start)
                .cmp(&(a.year, &a.start))
                .then(a.name.cmp(&b.name))
                .then(ia.cmp(ib))
        });
        let players = players
            .into_iter()
            .take(limit)
            .map(|(_, id, p)| DatabaseSuggestionDto {
                kind: SuggestionKind::Player,
                id,
                name: p.display.clone(),
                detail: p.country.clone(),
                games: p.games,
            });
        let tournaments =
            tournaments
                .into_iter()
                .take(limit)
                .map(|(id, t)| DatabaseSuggestionDto {
                    kind: SuggestionKind::Event,
                    id,
                    name: t.name.clone(),
                    detail: t.date(),
                    games: t.games,
                });
        players.chain(tournaments).collect()
    }

    fn game_moves(&self, g: u32) -> &[u8] {
        moves_of(&self.moves, &self.games[g as usize])
    }

    pub fn search(&self, q: &DatabaseQueryDto) -> Result<DatabaseSearchDto, String> {
        let filter = Filter::new(self, q);
        let target = q.position.as_deref().map(position_hashes).transpose()?;
        let found = self.find(&filter, target.as_ref());
        let next_move = target.map(|t| NextMove {
            db: self,
            stones: t.stones,
            symmetries: position::stabilizer(&position_codes(q.position.as_deref())),
        });

        let mut out = DatabaseSearchDto {
            total: found.len(),
            black_wins: 0,
            white_wins: 0,
            draws: 0,
            games: vec![],
            next_moves: vec![],
            ended: 0,
            player_total: 0,
            players: vec![],
        };
        let mut next: HashMap<u8, DatabaseNextMoveDto> = HashMap::new();
        let mut players: HashMap<u32, DatabasePlayerStatsDto> = HashMap::new();
        for &(g, s) in &found {
            let game = &self.games[g as usize];
            let result = game.result;
            tally(
                result,
                &mut out.black_wins,
                &mut out.white_wins,
                &mut out.draws,
            );
            for (id, black) in [(game.black, true), (game.white, false)] {
                players
                    .entry(id)
                    .or_insert_with(|| self.player_stats(id))
                    .add(result, black);
            }
            match next_move.as_ref().map(|n| n.of(g, s)) {
                None => {}
                Some(None) => out.ended += 1,
                Some(Some(m)) => next
                    .entry(m)
                    .or_insert_with(|| DatabaseNextMoveDto::new(m))
                    .add(result),
            }
        }

        out.next_moves = next.into_values().collect();
        out.next_moves.sort_by(|a, b| {
            b.games
                .cmp(&a.games)
                .then((a.point.x, a.point.y).cmp(&(b.point.x, b.point.y)))
        });
        let mut players: Vec<DatabasePlayerStatsDto> = players.into_values().collect();
        players.sort_by(|a, b| {
            b.games
                .cmp(&a.games)
                .then(a.name.cmp(&b.name))
                .then(a.id.cmp(&b.id))
        });
        out.player_total = players.len();
        out.players = page(players, q.player_offset, q.player_limit);
        out.games = page(found, q.offset, q.limit)
            .into_iter()
            .map(|(g, s)| {
                let mut row = self.row(g);
                row.next = next_move
                    .as_ref()
                    .and_then(|n| n.of(g, s))
                    .map(|m| code_point(m).into());
                row
            })
            .collect();
        Ok(out)
    }

    /// The games that meet `filter` and, if given, reach the position
    /// `target`, newest first, each with the symmetry that takes it to
    /// `target`'s orientation.
    fn find(&self, filter: &Filter<'_>, target: Option<&Hashes>) -> Vec<(u32, usize)> {
        let Some(t) = target.filter(|t| t.stones > 0) else {
            // Every game reaches the empty board as it is.
            return self
                .order
                .iter()
                .filter(|&&g| filter.matches(&self.games[g as usize]))
                .map(|&g| (g, 0))
                .collect();
        };
        let mut hits: Vec<(u32, usize)> = self
            .index
            .candidates(t.canonical())
            .filter(|&g| filter.matches(&self.games[g as usize]))
            .filter_map(|g| position::orientation(self.game_moves(g), t).map(|s| (g, s)))
            .collect();
        hits.sort_by_key(|&(g, _)| self.rank[g as usize]);
        // Two of a game's positions may share the index's key.
        hits.dedup_by_key(|&mut (g, _)| g);
        hits
    }

    fn row(&self, index: u32) -> DatabaseGameRowDto {
        let g = &self.games[index as usize];
        let t = self.tournaments.get(&g.tournament);
        DatabaseGameRowDto {
            index,
            id: g.id,
            black: self.player_name(g.black),
            white: self.player_name(g.white),
            tournament: t.map(|t| t.name.clone()).unwrap_or_default(),
            round: g.round.clone(),
            date: t.map(Tournament::date).unwrap_or_default(),
            rule: self
                .rules
                .iter()
                .find(|r| r.id == g.rule)
                .map(|r| r.name.clone())
                .unwrap_or_default(),
            result: g.result,
            moves: g.moves_len as usize,
            next: None,
        }
    }

    /// A player's entry with no games counted yet.
    fn player_stats(&self, id: u32) -> DatabasePlayerStatsDto {
        DatabasePlayerStatsDto {
            id,
            name: self.player_name(id),
            country: self
                .players
                .get(&id)
                .map(|p| p.country.clone())
                .unwrap_or_default(),
            games: 0,
            black: DatabaseScoreDto::default(),
            white: DatabaseScoreDto::default(),
        }
    }

    fn player_name(&self, id: u32) -> String {
        self.players
            .get(&id)
            .map(|p| p.display.clone())
            .unwrap_or_else(|| format!("#{id}"))
    }

    /// The game at `index`, in its own orientation as recorded; shown at
    /// the ply of `position` if it reaches that position.
    pub fn game(
        &self,
        index: u32,
        position: Option<&[PointDto]>,
    ) -> Result<DatabaseGameDto, String> {
        let g = self
            .games
            .get(index as usize)
            .ok_or_else(|| format!("no game {index} in the database"))?;
        let moves = self.game_moves(index);
        let target = position.map(position_hashes).transpose()?;
        let reached = target
            .as_ref()
            .filter(|t| position::orientation(moves, t).is_some());
        let ply = reached.map_or(moves.len(), |t| t.stones);
        let points: Vec<Point> = moves.iter().map(|&m| code_point(m)).collect();
        // Up to the first move the rules refuse: Black's forbidden moves in
        // a game of Gomoku's rules, or a move after a five.
        let mut game = Game::new();
        let mut illegal_at = None;
        for (i, &p) in points.iter().enumerate() {
            if game.is_over() || !game.is_legal(p) {
                illegal_at = Some(i + 1);
                break;
            }
            game.play(p);
        }
        let legal = illegal_at.map_or(points.len(), |i| i - 1);
        let mut row = self.row(index);
        row.next = points
            .get(ply)
            .filter(|_| reached.is_some())
            .map(|&p| p.into());
        let label = format!(
            "{} vs {}, {}{}",
            row.black,
            row.white,
            row.tournament,
            if row.round.is_empty() {
                String::new()
            } else {
                format!(" ({})", row.round)
            }
        );
        Ok(DatabaseGameDto {
            label,
            moves: points[..legal].iter().map(|&p| p.into()).collect(),
            ply: ply.min(legal),
            illegal_at,
            opening: self.openings.get(&g.opening).cloned().unwrap_or_default(),
            alt: g.alt.clone(),
            swap: g.swap.clone(),
            black_time: g.btime,
            white_time: g.wtime,
            info: g.info.clone(),
            row,
        })
    }
}

/// The range of `moves` (every game's, one after another) that is `g`'s.
fn moves_of<'a>(moves: &'a [u8], g: &RifGame) -> &'a [u8] {
    let start = g.moves_start as usize;
    &moves[start..start + g.moves_len as usize]
}

/// The page of `items` from `offset`: up to `limit`, or [`DEFAULT_PAGE`]
/// for 0.
fn page<T>(items: Vec<T>, offset: usize, limit: usize) -> Vec<T> {
    let limit = if limit == 0 { DEFAULT_PAGE } else { limit };
    items.into_iter().skip(offset).take(limit).collect()
}

/// Counts a game's result in Black's wins, White's or the draws.
fn tally(r: GameResult, black: &mut usize, white: &mut usize, draws: &mut usize) {
    match r {
        GameResult::Black => *black += 1,
        GameResult::White => *white += 1,
        GameResult::Draw => *draws += 1,
        GameResult::Unknown => {}
    }
}

impl DatabaseNextMoveDto {
    fn new(code: u8) -> Self {
        Self {
            point: code_point(code).into(),
            games: 0,
            black_wins: 0,
            white_wins: 0,
            draws: 0,
        }
    }

    fn add(&mut self, result: GameResult) {
        self.games += 1;
        tally(
            result,
            &mut self.black_wins,
            &mut self.white_wins,
            &mut self.draws,
        );
    }
}

impl DatabasePlayerStatsDto {
    /// Counts a game the player played, with Black if `black`.
    fn add(&mut self, result: GameResult, black: bool) {
        self.games += 1;
        let (score, won, lost) = if black {
            (&mut self.black, GameResult::Black, GameResult::White)
        } else {
            (&mut self.white, GameResult::White, GameResult::Black)
        };
        score.games += 1;
        match result {
            r if r == won => score.wins += 1,
            r if r == lost => score.losses += 1,
            GameResult::Draw => score.draws += 1,
            _ => {}
        }
    }
}

/// The move each game found plays next in the position searched for, in
/// the position's orientation: one move for those the position's own
/// symmetries make the same.
struct NextMove<'a> {
    db: &'a Database,
    /// The position's stones.
    stones: usize,
    /// The symmetries that leave the position as it is.
    symmetries: Vec<usize>,
}

impl NextMove<'_> {
    /// Game `g`'s next move, the game turned by `s` to the position's
    /// orientation; `None` if it ends there.
    fn of(&self, g: u32, s: usize) -> Option<u8> {
        let m = *self.db.game_moves(g).get(self.stones)?;
        let black = self.stones.is_multiple_of(2);
        Some(position::representative(&self.symmetries, position::transform(s, m), black).1)
    }
}

/// The hashes of the position after `moves`, which must be a position.
fn position_hashes(moves: &[PointDto]) -> Result<Hashes, String> {
    let mut played = [false; POINTS];
    let mut h = Hashes::default();
    for m in moves {
        if m.x >= SIZE || m.y >= SIZE {
            return Err(format!("{} is off the board", m.notation()));
        }
        let c = point_code(m.to_point());
        if std::mem::replace(&mut played[c as usize], true) {
            return Err(format!("{} is played twice", m.notation()));
        }
        h.play(c);
    }
    Ok(h)
}

/// The point codes of `moves`, a position checked by [`position_hashes`].
fn position_codes(moves: Option<&[PointDto]>) -> Vec<u8> {
    moves
        .unwrap_or_default()
        .iter()
        .map(|m| point_code(m.to_point()))
        .collect()
}

/// How well `text` is found in `search`, a name's lines lowercased: 0 at
/// the start of a line, 1 at the start of a word, 2 elsewhere; `None` if
/// not at all.
fn match_rank(search: &str, text: &str) -> Option<u8> {
    let mut best = None;
    for (i, _) in search.match_indices(text) {
        let before = search[..i].chars().next_back();
        let rank = match before {
            None | Some('\n') => 0,
            Some(c) if !c.is_alphanumeric() => 1,
            _ => 2,
        };
        best = Some(best.map_or(rank, |b: u8| b.min(rank)));
        if rank == 0 {
            break;
        }
    }
    best
}

/// A query's conditions on a game's players, tournament, year, rule and
/// result, with what its keywords are found in worked out once.
struct Filter<'a> {
    db: &'a Database,
    q: &'a DatabaseQueryDto,
    keywords: Vec<NameMatch>,
    years: Option<RangeInclusive<u16>>,
}

impl<'a> Filter<'a> {
    fn new(db: &'a Database, q: &'a DatabaseQueryDto) -> Self {
        let keywords = q
            .keywords
            .iter()
            .map(|k| k.trim().to_lowercase())
            .filter(|k| !k.is_empty())
            .map(|k| NameMatch::new(db, &k))
            .collect();
        let years = (q.year_from.is_some() || q.year_to.is_some())
            .then(|| q.year_from.unwrap_or(0)..=q.year_to.unwrap_or(u16::MAX));
        Self {
            db,
            q,
            keywords,
            years,
        }
    }

    fn matches(&self, g: &RifGame) -> bool {
        let q = self.q;
        let year = || self.db.tournaments.get(&g.tournament).map_or(0, |t| t.year);
        q.player_ids
            .iter()
            .all(|&id| g.black == id || g.white == id)
            && q.black_ids.iter().all(|&id| g.black == id)
            && q.white_ids.iter().all(|&id| g.white == id)
            && any_of(&q.tournament_ids, &g.tournament)
            && any_of(&q.rules, &g.rule)
            && any_of(&q.results, &g.result)
            && self.years.as_ref().is_none_or(|y| y.contains(&year()))
            && self.keywords.iter().all(|k| k.matches(g))
    }
}

/// Whether `set` holds `v`, or is empty: no condition.
fn any_of<T: PartialEq>(set: &[T], v: &T) -> bool {
    set.is_empty() || set.contains(v)
}

/// The players and the tournaments whose names hold a word.
struct NameMatch {
    /// By player id.
    players: Vec<bool>,
    tournaments: HashSet<u32>,
}

impl NameMatch {
    /// `word` is lowercased.
    fn new(db: &Database, word: &str) -> Self {
        let max_id = db.players.keys().max().copied().unwrap_or(0) as usize;
        let mut players = vec![false; max_id + 1];
        for (&id, p) in &db.players {
            players[id as usize] = p.search.contains(word);
        }
        let tournaments = db
            .tournaments
            .iter()
            .filter(|(_, t)| t.search.contains(word))
            .map(|(&id, _)| id)
            .collect();
        Self {
            players,
            tournaments,
        }
    }

    /// Whether the word is found in a player's name or the tournament's.
    fn matches(&self, g: &RifGame) -> bool {
        let player = |id: u32| self.players.get(id as usize).copied().unwrap_or(false);
        player(g.black) || player(g.white) || self.tournaments.contains(&g.tournament)
    }
}

#[cfg(test)]
mod tests;
