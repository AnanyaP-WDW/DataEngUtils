#![cfg(not(target_arch = "wasm32"))]

use dataengutils_engine::json::parquet_to_json;

fn bytes(path: &str) -> Vec<u8> {
    std::fs::read(format!("../e2e/fixtures/{path}")).unwrap()
}

const PEOPLE: &str = "parquet/people_snappy.parquet";

#[test]
fn schema_mode_lists_fields() {
    let output = parquet_to_json(&bytes(PEOPLE), "schema").unwrap();
    let value: serde_json::Value = serde_json::from_slice(&output.bytes).unwrap();
    assert!(value.is_array());
    assert_eq!(value[0]["name"], "id");
    assert_eq!(value[0]["dtype"], "i64");
    assert_eq!(output.column_count, 4);
}

#[test]
fn rows_mode_serialises_objects() {
    let output = parquet_to_json(&bytes(PEOPLE), "rows").unwrap();
    let value: serde_json::Value = serde_json::from_slice(&output.bytes).unwrap();
    assert_eq!(value.as_array().unwrap().len(), 5);
    assert_eq!(
        value[0],
        serde_json::json!({"id": 1, "name": "Alice", "age": 30, "city": "London"})
    );
    assert_eq!(output.row_count, 5);
}

#[test]
fn schema_preview_has_schema_and_preview() {
    let output = parquet_to_json(&bytes(PEOPLE), "schema_preview").unwrap();
    let value: serde_json::Value = serde_json::from_slice(&output.bytes).unwrap();
    assert_eq!(value["schema"][0]["name"], "id");
    assert_eq!(value["preview"].as_array().unwrap().len(), 5);
    assert_eq!(value["preview"][0]["name"], "Alice");
}

#[test]
fn rejects_unknown_mode() {
    let error = parquet_to_json(&bytes(PEOPLE), "nope").unwrap_err();
    assert_eq!(error.code, "json-mode");
}
