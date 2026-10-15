#![cfg(not(target_arch = "wasm32"))]
//! Cross-engine oracle tests: the arrow-rs engine must reproduce the observable
//! results the Polars backend produced for the committed `e2e/fixtures`.

use serde::Serialize;
use serde::de::DeserializeOwned;

use dataengutils_engine::csv::{detect_delimiter, resolve_delimiter, slice_after_rows};
use dataengutils_engine::merge::{merge_csvs, validate_merge_schemas};
use dataengutils_engine::parquet::{
    csv_to_parquet, inspect_parquet, parquet_to_csv, parquet_schema,
};
use dataengutils_engine::{
    avro, CsvOptions, CsvToParquetOptions, ParquetToCsvOptions, SchemaMode,
};

fn bytes(path: &str) -> Vec<u8> {
    std::fs::read(format!("../e2e/fixtures/{path}"))
        .unwrap_or_else(|error| panic!("fixture {path}: {error}"))
}

fn expected(path: &str) -> serde_json::Value {
    let text = std::fs::read_to_string(format!("../e2e/fixtures/expected/{path}"))
        .unwrap_or_else(|error| panic!("expected {path}: {error}"));
    serde_json::from_str(&text).unwrap()
}

fn assert_matches<T>(actual: &T, expected_name: &str)
where
    T: Serialize + DeserializeOwned + PartialEq + std::fmt::Debug,
{
    let wanted: T = serde_json::from_value(expected(expected_name)).unwrap();
    assert_eq!(actual, &wanted);
}

/// Layout- and identity-independent view of an inspection: what the user sees
/// (schema, row count, data preview). Row-group layout, writer identity, byte
/// sizes and per-row-group stats legitimately differ between engines.
fn stable_view(value: &serde_json::Value) -> serde_json::Value {
    let mut value = value.clone();
    if let Some(object) = value.as_object_mut() {
        for key in [
            "created_by",
            "key_value_metadata",
            "row_groups",
            "row_group_count",
            "file_size_bytes",
            "column_stats",
            "path",
        ] {
            object.remove(key);
        }
    }
    value
}

fn csv_options(has_header: bool, skip_rows: usize) -> CsvOptions {
    CsvOptions {
        has_header,
        delimiter: None,
        skip_rows,
    }
}

#[test]
fn detects_delimiters_like_polars() {
    assert_eq!(detect_delimiter(b"a,b,c\n1,2,3\n", 0), b',');
    assert_eq!(detect_delimiter(b"a|b|c|d\n1|2|3|4\n", 0), b'|');
    assert_eq!(detect_delimiter(b"a\tb\tc\n1\t2\t3\n", 0), b'\t');
    assert_eq!(detect_delimiter(b"x;y;z\n1;2;3\n", 0), b';');
}

#[test]
fn resolves_and_skips_preamble() {
    let semicolon = bytes("csv/preamble_semicolon.csv");
    assert_eq!(detect_delimiter(&semicolon, 7), b';');
    assert_eq!(resolve_delimiter(&None, &semicolon, 7), b';');
    assert_eq!(
        resolve_delimiter(&Some("auto".to_string()), &semicolon, 7),
        b';'
    );
    assert_eq!(
        resolve_delimiter(&Some("tab".to_string()), &semicolon, 0),
        b'\t'
    );

    let sliced = slice_after_rows(&semicolon, 7);
    assert!(sliced.starts_with(b"No;Title;Inventors;Country"));
}

#[test]
fn csv_schemas_match_polars() {
    let cases = [
        ("csv/people.csv", "csv_people.schema.json", 0usize),
        (
            "csv/preamble_semicolon.csv",
            "csv_preamble_semicolon.schema.json",
            7,
        ),
        ("csv/tab.tsv", "csv_tab.schema.json", 0),
        ("csv/pipe.csv", "csv_pipe.schema.json", 0),
        ("csv/merge_a.csv", "csv_merge_a.schema.json", 0),
        ("csv/merge_b.csv", "csv_merge_b.schema.json", 0),
    ];

    for (fixture, expected_name, skip_rows) in cases {
        let name = fixture.rsplit('/').next().unwrap();
        let options = csv_options(true, skip_rows);
        let schema = dataengutils_engine::csv::csv_schema(name, &bytes(fixture), &options).unwrap();
        assert_matches(&schema, expected_name);
    }
}

#[test]
fn inspect_parquet_matches_polars() {
    let cases = [
        (
            "parquet/people_snappy.parquet",
            "parquet_people_snappy.inspect.json",
        ),
        (
            "parquet/people_gzip.parquet",
            "parquet_people_gzip.inspect.json",
        ),
        (
            "parquet/people_zstd.parquet",
            "parquet_people_zstd.inspect.json",
        ),
        (
            "parquet/people_none.parquet",
            "parquet_people_uncompressed.inspect.json",
        ),
        (
            "parquet/multi_row_group.parquet",
            "parquet_multi_row_group.inspect.json",
        ),
        ("parquet/nested.parquet", "parquet_nested.inspect.json"),
        (
            "parquet/merged_permissive.parquet",
            "parquet_merged_permissive.inspect.json",
        ),
    ];

    for (fixture, expected_name) in cases {
        let name = fixture.rsplit('/').next().unwrap();
        let inspection = inspect_parquet(name, &bytes(fixture)).unwrap();
        assert_matches(&inspection, expected_name);
    }
}

#[test]
fn parquet_schema_matches_inspected_fields() {
    let inspection = inspect_parquet(
        "people_snappy.parquet",
        &bytes("parquet/people_snappy.parquet"),
    )
    .unwrap();
    let schema = parquet_schema(
        "people_snappy.parquet",
        &bytes("parquet/people_snappy.parquet"),
    )
    .unwrap();
    assert_eq!(schema.fields, inspection.fields);
    assert_eq!(schema.path, "people_snappy.parquet");
}

#[test]
fn inspect_avro_matches_polars() {
    let inspection = avro::inspect_avro("events.avro", &bytes("avro/events.avro")).unwrap();
    let wanted = expected("avro_events.inspect.json");

    // Compare structurally so whitespace/key order in schema_json does not matter.
    let wanted_schema: serde_json::Value =
        serde_json::from_str(wanted["schema_json"].as_str().unwrap()).unwrap();
    let actual_schema: serde_json::Value = serde_json::from_str(&inspection.schema_json).unwrap();
    assert_eq!(actual_schema, wanted_schema);

    let mut actual = serde_json::to_value(&inspection).unwrap();
    actual["schema_json"] = serde_json::Value::String("<ignored>".to_string());
    let mut wanted = wanted;
    wanted["schema_json"] = serde_json::Value::String("<ignored>".to_string());
    assert_eq!(actual, wanted);
}

#[test]
fn csv_to_parquet_reproduces_inspectable_subset() {
    let csv = bytes("csv/people.csv");
    let cases = [
        ("snappy", "parquet_people_snappy.inspect.json"),
        ("gzip", "parquet_people_gzip.inspect.json"),
        ("zstd", "parquet_people_zstd.inspect.json"),
        ("none", "parquet_people_uncompressed.inspect.json"),
    ];

    for (codec, expected_name) in cases {
        let options = CsvToParquetOptions {
            csv: csv_options(true, 0),
            compression: codec.to_string(),
        };
        let output = csv_to_parquet(&csv, &options).unwrap();
        assert_eq!(output.row_count, 5);
        assert_eq!(output.column_count, 4);

        let inspection = inspect_parquet("people.parquet", &output.bytes).unwrap();
        assert_eq!(stable_view(&serde_json::to_value(&inspection).unwrap()), stable_view(&expected(expected_name)));
    }
}

#[test]
fn parquet_to_csv_projection_matches_polars() {
    let options = ParquetToCsvOptions {
        select_columns: vec!["id".to_string(), "name".to_string()],
        row_limit: None,
        delimiter: ",".to_string(),
    };
    let output =
        parquet_to_csv(&bytes("parquet/people_snappy.parquet"), &options).unwrap();
    assert_eq!(output.row_count, 5);
    assert_eq!(output.column_count, 2);

    let actual = String::from_utf8(output.bytes).unwrap();
    let wanted = std::fs::read_to_string("../e2e/fixtures/expected/parquet_people_to_csv.csv").unwrap();
    assert_eq!(sorted_lines(&actual), sorted_lines(&wanted));
}

#[test]
fn parquet_to_csv_rejects_nested_and_honours_limit() {
    let options = ParquetToCsvOptions {
        select_columns: Vec::new(),
        row_limit: None,
        delimiter: ",".to_string(),
    };
    let error = parquet_to_csv(&bytes("parquet/nested.parquet"), &options).unwrap_err();
    assert_eq!(error.code, "csv-nested");
    assert!(error.message.contains("nested columns (tags)"));

    let limited = ParquetToCsvOptions {
        select_columns: Vec::new(),
        row_limit: Some(3),
        delimiter: ",".to_string(),
    };
    let output = parquet_to_csv(&bytes("parquet/people_snappy.parquet"), &limited).unwrap();
    assert_eq!(output.row_count, 3);
    assert_eq!(output.column_count, 4);
}

#[test]
fn validate_merge_schemas_matches_polars() {
    let names = vec!["merge_a.csv".to_string(), "merge_b.csv".to_string()];
    let a = bytes("csv/merge_a.csv");
    let b = bytes("csv/merge_b.csv");
    let files: Vec<&[u8]> = vec![&a, &b];
    let result = validate_merge_schemas(&names, &files, &csv_options(true, 0)).unwrap();
    assert_matches(&result, "merge_mismatch.validate.json");
    assert!(!result.valid);
}

#[test]
fn permissive_merge_matches_polars() {
    let names = vec!["merge_a.csv".to_string(), "merge_b.csv".to_string()];
    let a = bytes("csv/merge_a.csv");
    let b = bytes("csv/merge_b.csv");
    let files: Vec<&[u8]> = vec![&a, &b];

    let output = merge_csvs(&names, &files, SchemaMode::Permissive, &csv_options(true, 0), "snappy", &mut |_, _, _, _| {})
        .unwrap();
    assert_eq!(output.row_count, 4);
    assert_eq!(output.column_count, 3);

    let inspection = inspect_parquet("merged.parquet", &output.bytes).unwrap();
    assert_eq!(
        stable_view(&serde_json::to_value(&inspection).unwrap()),
        stable_view(&expected("parquet_merged_permissive.inspect.json"))
    );
}

#[test]
fn strict_merge_rejects_schema_mismatch() {
    let names = vec!["merge_a.csv".to_string(), "merge_b.csv".to_string()];
    let a = bytes("csv/merge_a.csv");
    let b = bytes("csv/merge_b.csv");
    let files: Vec<&[u8]> = vec![&a, &b];

    let error = merge_csvs(&names, &files, SchemaMode::Strict, &csv_options(true, 0), "snappy", &mut |_, _, _, _| {})
        .unwrap_err();
    assert_eq!(error.code, "merge-schema-mismatch");
    assert!(error.message.contains("Schema mismatch in strict mode"));
}

fn sorted_lines(text: &str) -> Vec<String> {
    let mut lines: Vec<String> = text
        .lines()
        .filter(|line| !line.is_empty())
        .map(str::to_string)
        .collect();
    lines.sort();
    lines
}
