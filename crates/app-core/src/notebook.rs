//! The notebook file: a game with its metadata, its variations and, by
//! position, the user's comment, the engines' results and the mates found.
//! JSON, described by `app/public/schemas/notebook-v1.schema.json`, which a
//! test here generates from these types (their doc comments are its
//! descriptions). The `file` module reads, checks and writes it.
//!
//! The types are the file's own, apart from the DTOs of the engine's
//! protocol and the frontend: a change there does not change the file.
//!
//! What may change within a version: optional properties may be added. A
//! property this version does not know is kept in `extra` and written back.
//! Anything else (another meaning, a new value of an enum, a new required
//! property) takes a new [`VERSION`].

use quintet::board::Point;
#[cfg(test)]
use schemars::JsonSchema;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::{Map, Value};

mod file;

pub use file::{format, parse};

/// What `format` says in every notebook file.
pub const FORMAT: &str = "renju-note";

/// The version of the format that this app writes, and the only one it reads.
pub const VERSION: u32 = 1;

/// Where the schema of [`VERSION`] is published.
pub const SCHEMA_URL: &str = "https://v2.renju-note.com/schemas/notebook-v1.schema.json";

/// Properties this version does not know, written back as they were read.
type Extra = Map<String, Value>;

/// A point of the board, a string such as `H8` in the file.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Coord(pub Point);

impl Serialize for Coord {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(&self.0)
    }
}

impl<'de> Deserialize<'de> for Coord {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let s = String::deserialize(deserializer)?;
        // `Point`'s own parser is laxer: only its own notation is taken.
        s.parse::<Point>()
            .ok()
            .filter(|p| p.to_string() == s)
            .map(Coord)
            .ok_or_else(|| serde::de::Error::custom(format!("{s:?} is not a point (A1 to O15)")))
    }
}

#[cfg(test)]
impl JsonSchema for Coord {
    fn schema_name() -> std::borrow::Cow<'static, str> {
        "Point".into()
    }

    fn json_schema(_: &mut schemars::SchemaGenerator) -> schemars::Schema {
        schemars::json_schema!({
            "description": "A point of the board: its column, A to O from the left, and its row, 1 to 15 from the bottom.",
            "type": "string",
            "pattern": "^[A-O]([1-9]|1[0-5])$",
            "examples": ["H8"],
        })
    }
}

/// A Renju Note notebook: a game with its metadata, its variations and, by
/// position, comments, engine results and mates. Properties that are not described
/// here are allowed, and kept by the app.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct Notebook {
    /// The URL of this schema.
    #[serde(rename = "$schema", default, skip_serializing_if = "Option::is_none")]
    pub schema: Option<String>,
    /// Tells a notebook from other JSON files.
    #[cfg_attr(test, schemars(extend("const" = FORMAT)))]
    pub format: String,
    /// The version of the format. Only a change that older apps would
    /// misread increases it.
    #[cfg_attr(test, schemars(extend("const" = VERSION)))]
    pub version: u32,
    /// The game's metadata.
    #[serde(default)]
    pub game: GameInfo,
    /// The game's moves from the empty board, Black first.
    pub moves: Vec<Coord>,
    /// The variations: lines that leave the game's moves, or go on after
    /// their end. Each is every move from the empty board, Black first. The
    /// lines make a tree with the game's moves; of the moves that follow a
    /// position, the one whose line comes first is the first.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub variations: Vec<Vec<Coord>>,
    /// The positions that have a comment, an engine result or a mate. The
    /// moves of one on none of the lines are a variation.
    #[serde(default)]
    pub positions: Vec<Position>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// The game's metadata: every property may be left out.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct GameInfo {
    /// The player of Black.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub black: Option<Player>,
    /// The player of White.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub white: Option<Player>,
    /// The tournament's name.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tournament: Option<String>,
    /// The round of the tournament.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub round: Option<String>,
    /// When the game was played, as precisely as it is known: preferably
    /// `YYYY-MM-DD`, `YYYY-MM` or `YYYY`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub date: Option<String>,
    /// The opening rule's name.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rule: Option<String>,
    /// The opening's name.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub opening: Option<String>,
    /// The game's result.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub result: Option<GameResult>,
    /// Text about the whole game.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    /// Where the game was taken from.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<Source>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// A player of the game.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct Player {
    pub name: String,
    #[serde(flatten)]
    pub extra: Extra,
}

/// A game's result: the winner, `draw`, or `unknown`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema), schemars(inline))]
#[serde(rename_all = "camelCase")]
pub enum GameResult {
    Black,
    White,
    Draw,
    Unknown,
}

/// The record a game was taken from, as it was there.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct Source {
    /// What the record is of: `renjunet` for RenjuNet's games database.
    #[cfg_attr(test, schemars(extend("examples" = ["renjunet"])))]
    pub kind: String,
    /// The game's id there.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<u64>,
    /// The database's `alt`: the fifth moves offered.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alt: Option<String>,
    /// The database's `swap`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub swap: Option<String>,
    /// The database's `btime`: Black's time.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub black_time: Option<u64>,
    /// The database's `wtime`: White's time.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub white_time: Option<u64>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// What is known about one position. A position is the moves that lead to
/// it, in their order: the same stones played in another order are another
/// position.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct Position {
    /// The moves from the empty board to the position, Black first; none for
    /// the start position.
    pub moves: Vec<Coord>,
    /// The user's comment: plain text, which may have several lines.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    /// The engines' results: one for each name and version of an engine, the
    /// one with the most nodes, or of those with as many the latest.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub analyses: Vec<Analysis>,
    /// The mates found: one for each attacker and set of added stones.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub mates: Vec<Mate>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// An engine's result. `value` and `mateIn` exclude each other.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema), schemars(extend("not" = {
    "properties": { "value": { "type": "integer" }, "mateIn": { "type": "integer" } },
    "required": ["value", "mateIn"],
})))]
#[serde(rename_all = "camelCase")]
pub struct Analysis {
    pub engine: Engine,
    /// The best move.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub best: Option<Coord>,
    /// The principal variation, `best` first.
    #[serde(default)]
    pub pv: Vec<Coord>,
    /// The chance that the side to move wins, 0 to 1.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, schemars(range(min = 0.0, max = 1.0)))]
    pub win_rate: Option<f64>,
    /// The evaluation for the side to move: a winning chance of
    /// 1 / (1 + exp(-value / 250)). Not given for a mate.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<i32>,
    /// For a mate, the plies to the five: positive when the side to move
    /// wins, negative when it loses.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mate_in: Option<i32>,
    /// The nodes searched; 0 when the engine does not tell.
    pub nodes: u64,
    /// The time the search took, in milliseconds.
    pub elapsed_ms: u64,
    /// The depth reached; 0 when the engine does not tell.
    pub depth: u32,
    /// The limits the search was given.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub limits: Option<Limits>,
    /// When the result was found, in UTC: RFC 3339 with a `Z`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, schemars(extend(
        "format" = "date-time",
        "pattern" = r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$",
    )))]
    pub analyzed_at: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// The engine that gave a result.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct Engine {
    pub name: String,
    /// `null` when the engine does not tell.
    #[serde(default)]
    pub version: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// A search's limits: `null` for none.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct Limits {
    /// The time limit, in milliseconds.
    #[serde(default)]
    pub time_ms: Option<u64>,
    #[serde(default)]
    pub max_nodes: Option<u64>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// A mate the mate solver found.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct Mate {
    /// Who mates. An attacker who is not to move attacks after the side to
    /// move passes.
    pub attacker: Color,
    /// The stones put on the position outside its moves.
    #[serde(default)]
    pub added_stones: AddedStones,
    /// What the solver was asked.
    pub query: MateQuery,
    /// The mate's moves, the attacker's first.
    #[cfg_attr(test, schemars(length(min = 1)))]
    pub line: Vec<Coord>,
    pub end: MateEnd,
    /// The nodes the solver searched.
    pub nodes: u64,
    /// The time the solver took, in milliseconds.
    pub elapsed_ms: u64,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema), schemars(inline))]
#[serde(rename_all = "camelCase")]
pub enum Color {
    Black,
    White,
}

/// Stones put on a position outside its moves, in any order.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct AddedStones {
    #[serde(default)]
    pub black: Vec<Coord>,
    #[serde(default)]
    pub white: Vec<Coord>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// A question for the mate solver.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct MateQuery {
    pub mode: MateMode,
    /// The most moves of the attacker in the mate.
    pub limit: u8,
    /// VCT only: the most moves of the attacker in the VCF that makes a
    /// threat.
    pub threat_limit: u8,
    /// `null` for no node limit.
    #[serde(default)]
    pub max_nodes: Option<u64>,
    /// The time limit in milliseconds, or `null` for none.
    #[serde(default)]
    pub time_ms: Option<u64>,
    /// The mate at the smallest limit was asked for.
    #[serde(default)]
    pub shortest: bool,
    /// The attacker's fours that the mate does not need were left out.
    #[serde(default)]
    pub drop_redundant_four: bool,
    #[serde(flatten)]
    pub extra: Extra,
}

/// The kind of mate looked for, and how: `vcf` by fours alone, the others
/// by fours and threes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema), schemars(inline))]
#[serde(rename_all = "camelCase")]
pub enum MateMode {
    Vcf,
    VctDfs,
    VctPns,
    VctDfpns,
    VctAuto,
}

/// How a mate's line ends.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(JsonSchema))]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum MateEnd {
    /// On two points that make a five, which the defender cannot both block.
    Fours {
        first: Coord,
        second: Coord,
        #[serde(flatten)]
        extra: Extra,
    },
    /// On a four that the defender, Black, must block on a forbidden point.
    Forbidden {
        point: Coord,
        #[serde(flatten)]
        extra: Extra,
    },
    /// On neither: the line itself ends with the five.
    Unknown {
        #[serde(flatten)]
        extra: Extra,
    },
}

#[cfg(test)]
mod tests;
