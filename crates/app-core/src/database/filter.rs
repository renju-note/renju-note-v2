//! The conditions of a query on a game, its position apart.

use std::collections::HashSet;
use std::ops::RangeInclusive;

use super::rif::RifGame;
use super::{Database, DatabaseQueryDto};

/// A query's conditions on a game's players, tournament, year, rule and
/// result, with what its keywords are found in worked out once.
pub struct Filter<'a> {
    db: &'a Database,
    q: &'a DatabaseQueryDto,
    keywords: Vec<NameMatch>,
    years: Option<RangeInclusive<u16>>,
}

impl<'a> Filter<'a> {
    pub fn new(db: &'a Database, q: &'a DatabaseQueryDto) -> Self {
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

    pub fn matches(&self, g: &RifGame) -> bool {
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
