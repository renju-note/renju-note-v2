//! What the database is asked, and what it answers.

use serde::{Deserialize, Serialize};

use super::code_point;
use crate::protocol::PointDto;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum GameResult {
    Black,
    White,
    Draw,
    Unknown,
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

/// Counts a game's result in Black's wins, White's or the draws.
pub(super) fn tally(r: GameResult, black: &mut usize, white: &mut usize, draws: &mut usize) {
    match r {
        GameResult::Black => *black += 1,
        GameResult::White => *white += 1,
        GameResult::Draw => *draws += 1,
        GameResult::Unknown => {}
    }
}

impl DatabaseNextMoveDto {
    pub(super) fn new(code: u8) -> Self {
        Self {
            point: code_point(code).into(),
            games: 0,
            black_wins: 0,
            white_wins: 0,
            draws: 0,
        }
    }

    pub(super) fn add(&mut self, result: GameResult) {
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
    pub(super) fn add(&mut self, result: GameResult, black: bool) {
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
