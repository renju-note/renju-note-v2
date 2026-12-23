//! Reads and writes a notebook file: what its types leave open is checked,
//! and its content brought in order.

use std::collections::{HashMap, HashSet};

use quintet::board::Point;
use serde_json::Value;

use super::*;
use crate::game::Game;
use crate::protocol::PlayerDto;

impl Color {
    fn player(self) -> PlayerDto {
        match self {
            Color::Black => PlayerDto::Black,
            Color::White => PlayerDto::White,
        }
    }
}

/// Reads a notebook file, checks it and brings it in order (see
/// [`Notebook::normalize`]). The error says where the file is wrong.
pub fn parse(text: &str) -> Result<Notebook, String> {
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    // The format and version first: a file of another version may not have
    // this one's shape, and is not a broken one.
    let value: Value = serde_json::from_str(text).map_err(|e| format!("not a JSON file: {e}"))?;
    if value.get("format").and_then(Value::as_str) != Some(FORMAT) {
        return Err(format!("not a notebook: `format` is not {FORMAT:?}"));
    }
    match value.get("version").and_then(Value::as_u64) {
        Some(v) if v == u64::from(VERSION) => {}
        Some(v) if v > u64::from(VERSION) => {
            return Err(format!(
                "the notebook is of version {v} of the format, newer than this app reads ({VERSION})"
            ));
        }
        _ => return Err("the notebook has no valid `version`".into()),
    }
    let mut notebook: Notebook = serde_path_to_error::deserialize(value).map_err(|e| {
        let path = e.path().to_string();
        format!("{path}: {}", e.into_inner())
    })?;
    notebook.validate()?;
    notebook.normalize();
    Ok(notebook)
}

/// The text of a notebook file, which [`parse`] reads back as `notebook`.
pub fn format(mut notebook: Notebook) -> Result<String, String> {
    notebook.schema = Some(SCHEMA_URL.into());
    notebook.format = FORMAT.into();
    notebook.version = VERSION;
    notebook.validate()?;
    notebook.normalize();
    let json = serde_json::to_string_pretty(&notebook).map_err(|e| e.to_string())?;
    Ok(json + "\n")
}

impl Notebook {
    /// Checks what the types leave open: that the moves are legal and the
    /// figures in range.
    fn validate(&self) -> Result<(), String> {
        Game::from_moves(&points(&self.moves)).map_err(|e| format!("moves: {e}"))?;
        for (i, line) in self.variations.iter().enumerate() {
            Game::from_moves(&points(line)).map_err(|e| format!("variations[{i}]: {e}"))?;
        }
        for (i, position) in self.positions.iter().enumerate() {
            position
                .validate()
                .map_err(|e| format!("positions[{i}].{e}"))?;
        }
        Ok(())
    }

    /// Merges the entries of the same position, engine or mate, and drops
    /// the positions nothing is known about. Every position left is on one of
    /// the lines, and no variation is only the start of another line.
    fn normalize(&mut self) {
        let mut merged: Vec<Position> = Vec::new();
        let mut index: HashMap<Vec<Coord>, usize> = HashMap::new();
        for position in std::mem::take(&mut self.positions) {
            match index.get(&position.moves) {
                Some(&i) => merged[i].merge(position),
                None => {
                    index.insert(position.moves.clone(), merged.len());
                    // Merged into an empty one, its own entries are merged.
                    let mut target = Position::empty(position.moves.clone());
                    target.merge(position);
                    merged.push(target);
                }
            }
        }
        merged.retain(|p| !p.is_empty());
        self.positions = merged;

        let mut lines = std::mem::take(&mut self.variations);
        lines.extend(self.positions.iter().map(|p| p.moves.clone()));
        // The positions a line goes on from: a line that is one of them is
        // only the start of another.
        let mut passed: HashSet<&[Coord]> = HashSet::new();
        for line in lines.iter().chain([&self.moves]) {
            passed.extend((0..line.len()).map(|n| &line[..n]));
        }
        let mut seen: HashSet<&[Coord]> = HashSet::from([&self.moves[..]]);
        self.variations = lines
            .iter()
            .filter(|line| !passed.contains(&line[..]) && seen.insert(line))
            .cloned()
            .collect();
    }
}

impl Position {
    fn empty(moves: Vec<Coord>) -> Self {
        Self {
            moves,
            comment: None,
            analyses: vec![],
            mates: vec![],
            extra: Extra::new(),
        }
    }

    fn is_empty(&self) -> bool {
        self.comment.is_none()
            && self.analyses.is_empty()
            && self.mates.is_empty()
            && self.extra.is_empty()
    }

    fn validate(&self) -> Result<(), String> {
        let moves = points(&self.moves);
        Game::from_moves(&moves).map_err(|e| format!("moves: {e}"))?;
        for (i, analysis) in self.analyses.iter().enumerate() {
            analysis
                .validate()
                .map_err(|e| format!("analyses[{i}].{e}"))?;
        }
        for (i, mate) in self.mates.iter().enumerate() {
            mate.validate(&moves)
                .map_err(|e| format!("mates[{i}].{e}"))?;
        }
        Ok(())
    }

    /// Adds what `other`, of the same position and later in the file, says.
    fn merge(&mut self, other: Position) {
        if let Some(theirs) = other.comment.filter(|c| !c.is_empty()) {
            match &mut self.comment {
                Some(ours) if *ours == theirs => {}
                Some(ours) => {
                    ours.push_str("\n\n");
                    ours.push_str(&theirs);
                }
                None => self.comment = Some(theirs),
            }
        }
        for analysis in other.analyses {
            match self
                .analyses
                .iter_mut()
                .find(|a| a.engine.is_same(&analysis.engine))
            {
                Some(kept) if analysis.supersedes(kept) => *kept = analysis,
                Some(_) => {}
                None => self.analyses.push(analysis),
            }
        }
        for mate in other.mates {
            match self.mates.iter_mut().find(|m| m.key() == mate.key()) {
                Some(kept) => *kept = mate,
                None => self.mates.push(mate),
            }
        }
        for (key, value) in other.extra {
            self.extra.entry(key).or_insert(value);
        }
    }
}

impl Engine {
    fn is_same(&self, other: &Engine) -> bool {
        self.name == other.name && self.version == other.version
    }
}

impl Analysis {
    /// Whether this result takes the place of `kept`, an earlier one of the
    /// same engine: it has more nodes, or as many and is not older.
    fn supersedes(&self, kept: &Analysis) -> bool {
        // Without the `Z`, times compare as text, fractions included.
        let time = |a: &Analysis| {
            a.analyzed_at
                .as_deref()
                .map(|t| t.trim_end_matches('Z').to_owned())
        };
        (self.nodes, time(self)) >= (kept.nodes, time(kept))
    }

    fn validate(&self) -> Result<(), String> {
        if self.win_rate.is_some_and(|r| !(0.0..=1.0).contains(&r)) {
            return Err("winRate: not within 0 and 1".into());
        }
        if self.value.is_some() && self.mate_in.is_some() {
            return Err("value: given together with mateIn".into());
        }
        if self.analyzed_at.as_deref().is_some_and(|t| !is_utc_time(t)) {
            return Err("analyzedAt: not a UTC time such as 2026-01-31T12:34:56Z".into());
        }
        Ok(())
    }
}

impl Mate {
    /// What tells a position's mates apart: the attacker and the stones
    /// added, in any order.
    fn key(&self) -> (Color, Vec<String>, Vec<String>) {
        let sorted = |stones: &[Coord]| {
            let mut names: Vec<String> = stones.iter().map(|c| c.0.to_string()).collect();
            names.sort();
            names
        };
        (
            self.attacker,
            sorted(&self.added_stones.black),
            sorted(&self.added_stones.white),
        )
    }

    /// Checks that the line can be played after `moves`.
    fn validate(&self, moves: &[Point]) -> Result<(), String> {
        if self.line.is_empty() {
            return Err("line: no moves".into());
        }
        let stones = |color: Color, coords: &[Coord]| -> Vec<_> {
            let player = color.player().to_player();
            coords.iter().map(|c| (player, c.0)).collect()
        };
        let setup = [
            stones(Color::Black, &self.added_stones.black),
            stones(Color::White, &self.added_stones.white),
        ]
        .concat();
        let base =
            Game::from_setup(&setup, None, moves).map_err(|e| format!("addedStones: {e}"))?;
        // An attacker who is not to move attacks after a pass.
        let to_move = base.turn() == self.attacker.player().to_player();
        let pass_at = (!to_move).then_some(moves.len());
        let mut all = moves.to_vec();
        all.extend(points(&self.line));
        Game::from_setup(&setup, pass_at, &all).map_err(|e| format!("line: {e}"))?;
        Ok(())
    }
}

fn points(coords: &[Coord]) -> Vec<Point> {
    coords.iter().map(|c| c.0).collect()
}

/// Whether `s` has the form `YYYY-MM-DDThh:mm:ss[.fff]Z`.
fn is_utc_time(s: &str) -> bool {
    let Some(s) = s.strip_suffix('Z') else {
        return false;
    };
    let (seconds, fraction) = match s.split_once('.') {
        Some((seconds, fraction)) => (seconds, Some(fraction)),
        None => (s, None),
    };
    let form = b"dddd-dd-ddTdd:dd:dd";
    seconds.len() == form.len()
        && seconds.bytes().zip(form).all(|(c, &f)| match f {
            b'd' => c.is_ascii_digit(),
            f => c == f,
        })
        && fraction.is_none_or(|f| !f.is_empty() && f.bytes().all(|c| c.is_ascii_digit()))
}
