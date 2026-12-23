//! WebAssembly entry points of the GUI's own logic for the browser Web
//! Workers: the rules, records and direct quintet calls of
//! `quintet_ai_app_core`. The engine is another module (`crates/engine-wasm`).
//!
//! All complex types cross the JS boundary as JSON strings matching the
//! `quintet_ai_app_core::protocol` DTOs so that the Web Workers and the
//! Tauri v2 backend share an identical wire format.

use std::cell::RefCell;

use js_sys::Date;
use quintet::board::Point;
use quintet_ai_app_core::database::{Database, DatabaseQueryDto};
use quintet_ai_app_core::game::Game;
use quintet_ai_app_core::mate::{self, MateQueryDto};
use quintet_ai_app_core::notebook::{self, Notebook};
use quintet_ai_app_core::protocol::{EngineReportDto, PointDto, SetupDto};
use quintet_ai_app_core::record;
use wasm_bindgen::prelude::*;

/// Parses move text (quintet notation or TSV) into a JSON array of records.
#[wasm_bindgen]
pub fn parse_records(text: &str) -> String {
    serde_json::to_string(&record::parse(text)).unwrap_or_else(|_| "[]".into())
}

/// Formats a JSON array of `PointDto` into quintet notation (`H8,I9,G7`).
#[wasm_bindgen]
pub fn format_moves(moves_json: &str) -> Result<String, JsValue> {
    let pts = parse_points(moves_json)?;
    Ok(record::format(&pts))
}

/// Reads a notebook file's text, checked and in order, as `Notebook` JSON.
#[wasm_bindgen]
pub fn parse_notebook(text: &str) -> Result<String, JsValue> {
    to_json(&notebook::parse(text).map_err(js_error)?)
}

/// Formats `notebook_json` (a `Notebook`) into a notebook file's text.
#[wasm_bindgen]
pub fn format_notebook(notebook_json: &str) -> Result<String, JsValue> {
    let notebook: Notebook = serde_json::from_str(notebook_json).map_err(js_error)?;
    notebook::format(notebook).map_err(js_error)
}

/// Computes a `GameSnapshotDto` for `all_moves_json` positioned at `ply`,
/// with the stones and pass of `setup_json` (a `SetupDto`).
#[wasm_bindgen]
pub fn game_snapshot(
    all_moves_json: &str,
    setup_json: &str,
    ply: usize,
) -> Result<String, JsValue> {
    let mut game = game_of(all_moves_json, setup_json)?;
    game.goto(ply);
    to_json(&game.snapshot())
}

/// Validates and plays `(x, y)` on top of `moves_json` (with the setup of
/// `setup_json`), returning the updated `GameSnapshotDto` as JSON
/// or an error message if illegal.
#[wasm_bindgen]
pub fn play_move(moves_json: &str, setup_json: &str, x: u8, y: u8) -> Result<String, JsValue> {
    let mut game = game_of(moves_json, setup_json)?;
    let point =
        Point::new(x, y).ok_or_else(|| js_error(format!("point out of range: ({x}, {y})")))?;
    game.try_play(point).map_err(js_error)?;
    to_json(&game.snapshot())
}

/// The position after `moves_json` as the lines of a piskvork `BOARD`
/// block for the side to move (JSON array of strings, without `BOARD` and
/// `DONE`).
#[wasm_bindgen]
pub fn board_lines(moves_json: &str) -> Result<String, JsValue> {
    let pts = parse_points(moves_json)?;
    let game = Game::from_moves(&pts).map_err(js_error)?;
    let lines = quintet_ai_protocol::board_lines(game.board(), game.turn());
    to_json(&lines)
}

/// Asks quintet's mate solver `query_json` (a `MateQueryDto`) on the
/// position after `moves_json`, with the setup of `setup_json`, and
/// returns an `EngineReportDto::Mate` JSON string.
#[wasm_bindgen]
pub fn run_mate(
    job_id: u64,
    moves_json: &str,
    setup_json: &str,
    query_json: &str,
) -> Result<String, JsValue> {
    let game = game_of(moves_json, setup_json)?;
    let query: MateQueryDto = serde_json::from_str(query_json).map_err(js_error)?;
    let start = Date::now();
    let deadline = query.time_ms.map(|t| start + t as f64);
    let should_stop = move || deadline.is_some_and(|d| Date::now() >= d);
    let (answer, nodes) = mate::solve(game.board(), &query, &should_stop);
    let report = EngineReportDto::Mate {
        id: job_id,
        query,
        answer,
        nodes,
        elapsed_ms: (Date::now() - start).max(0.0) as u64,
    };
    to_json(&report)
}

/// The game of `moves_json` with the setup of `setup_json`.
fn game_of(moves_json: &str, setup_json: &str) -> Result<Game, JsValue> {
    let pts = parse_points(moves_json)?;
    let setup: SetupDto = serde_json::from_str(setup_json).map_err(js_error)?;
    setup.game(&pts).map_err(js_error)
}

fn parse_points(moves_json: &str) -> Result<Vec<Point>, JsValue> {
    let dtos: Vec<PointDto> = serde_json::from_str(moves_json).map_err(js_error)?;
    Ok(dtos.into_iter().map(PointDto::to_point).collect())
}

thread_local! {
    /// The games database opened in this worker: closed with the worker.
    static DATABASE: RefCell<Option<Database>> = const { RefCell::new(None) };
}

/// Opens a RIF file's bytes (gzip-compressed or not) as this worker's games
/// database, in place of any other, and returns its `DatabaseInfoDto` JSON.
#[wasm_bindgen]
pub fn database_load(bytes: &[u8]) -> Result<String, JsValue> {
    // The old database goes first, so that both are never in memory.
    DATABASE.with_borrow_mut(|db| *db = None);
    let db = Database::load(bytes).map_err(js_error)?;
    let info = db.info();
    DATABASE.with_borrow_mut(|slot| *slot = Some(db));
    to_json(&info)
}

/// Searches the database with `query_json` (a `DatabaseQueryDto`) and returns
/// a `DatabaseSearchDto` JSON string.
#[wasm_bindgen]
pub fn database_search(query_json: &str) -> Result<String, JsValue> {
    let query: DatabaseQueryDto = serde_json::from_str(query_json).map_err(js_error)?;
    with_database(|db| db.search(&query))
}

/// Up to `limit` players and tournaments whose names hold `text`, as a
/// `DatabaseSuggestionDto` array JSON string.
#[wasm_bindgen]
pub fn database_suggest(text: &str, limit: usize) -> Result<String, JsValue> {
    with_database(|db| Ok(db.suggest(text, limit)))
}

/// The database's game at `index` as a `DatabaseGameDto` JSON string, in
/// its own orientation, shown at the ply of `position_json` (a `PointDto`
/// array) if given and the game reaches it.
#[wasm_bindgen]
pub fn database_game(index: u32, position_json: Option<String>) -> Result<String, JsValue> {
    let position: Option<Vec<PointDto>> = position_json
        .map(|p| serde_json::from_str(&p))
        .transpose()
        .map_err(js_error)?;
    with_database(|db| db.game(index, position.as_deref()))
}

fn with_database<T: serde::Serialize>(
    f: impl FnOnce(&Database) -> Result<T, String>,
) -> Result<String, JsValue> {
    DATABASE.with_borrow(|db| {
        let db = db
            .as_ref()
            .ok_or_else(|| JsValue::from_str("no database is open"))?;
        to_json(&f(db).map_err(js_error)?)
    })
}

fn to_json<T: serde::Serialize>(value: &T) -> Result<String, JsValue> {
    serde_json::to_string(value).map_err(js_error)
}

/// An error as JavaScript sees it: a string, its message.
fn js_error(e: impl std::fmt::Display) -> JsValue {
    JsValue::from_str(&e.to_string())
}
