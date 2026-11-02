#![cfg(not(target_arch = "wasm32"))]

//! Query / predicate / pruning tests against committed fixtures. Expectations
//! are hand-computed from the known data (no engine-authored oracle), so the
//! people fixture is: 1 Alice 30 London, 2 Bob 25 Paris, 3 Carol 41 Berlin,
//! 4 Dan 37 Madrid, 5 Eve 29 Rome.

use arrow_array::{ArrayRef, Int64Array, RecordBatch, StringArray, UInt32Array};
use arrow_schema::{DataType, Field, Schema};
use dataengutils_engine::query::{
    export_query, prune_row_groups, query_preview, Filter, Literal, Op, Query, QueryResult,
};
use parquet::arrow::ArrowWriter;
use parquet::file::properties::WriterProperties;
use std::sync::Arc;

fn bytes(path: &str) -> Vec<u8> {
    std::fs::read(format!("../e2e/fixtures/{path}"))
        .unwrap_or_else(|error| panic!("fixture {path}: {error}"))
}

const PEOPLE: &str = "people_snappy.parquet";

fn cmp(column: &str, op: Op, value: Literal) -> Filter {
    Filter::Cmp {
        column: column.to_string(),
        op,
        value,
    }
}

fn query(filter: Option<Filter>) -> Query {
    Query {
        select: Vec::new(),
        filter,
        offset: None,
        limit: None,
    }
}

fn ids(result: &QueryResult) -> Vec<String> {
    result.rows.iter().map(|row| row[0].clone()).collect()
}

#[test]
fn filters_numeric_greater_than() {
    let result = query_preview(
        PEOPLE,
        &bytes("parquet/people_snappy.parquet"),
        &query(Some(cmp("age", Op::Gt, Literal::Int(30)))),
    )
    .unwrap();
    assert_eq!(ids(&result), vec!["3", "4"]);
    assert_eq!(result.matched_rows, 2);
    assert_eq!(result.total_rows, 5);
}

#[test]
fn filters_string_equality() {
    let result = query_preview(
        PEOPLE,
        &bytes("parquet/people_snappy.parquet"),
        &query(Some(cmp("city", Op::Eq, Literal::Str("Paris".into())))),
    )
    .unwrap();
    assert_eq!(ids(&result), vec!["2"]);
}

#[test]
fn filters_and_not_equal() {
    let result = query_preview(
        PEOPLE,
        &bytes("parquet/people_snappy.parquet"),
        &query(Some(Filter::And {
            filters: vec![
                cmp("age", Op::Ge, Literal::Int(30)),
                cmp("city", Op::Ne, Literal::Str("London".into())),
            ],
        })),
    )
    .unwrap();
    assert_eq!(ids(&result), vec!["3", "4"]);
}

#[test]
fn filters_in_list() {
    let result = query_preview(
        PEOPLE,
        &bytes("parquet/people_snappy.parquet"),
        &query(Some(Filter::In {
            column: "id".into(),
            values: vec![Literal::Int(1), Literal::Int(3), Literal::Int(5)],
        })),
    )
    .unwrap();
    assert_eq!(ids(&result), vec!["1", "3", "5"]);
}

#[test]
fn projects_selected_columns() {
    let result = query_preview(
        PEOPLE,
        &bytes("parquet/people_snappy.parquet"),
        &Query {
            select: vec!["name".into()],
            filter: None,
            offset: None,
            limit: None,
        },
    )
    .unwrap();
    assert_eq!(result.columns, vec!["name"]);
    assert_eq!(result.rows[0], vec!["\"Alice\""]);
}

#[test]
fn applies_offset_and_limit() {
    let mut q = query(None);
    q.limit = Some(2);
    q.offset = Some(1);
    let result = query_preview(PEOPLE, &bytes("parquet/people_snappy.parquet"), &q).unwrap();
    assert_eq!(ids(&result), vec!["2", "3"]);
    assert_eq!(result.returned_rows, 2);
    assert_eq!(result.matched_rows, 5);
}

#[test]
fn filters_is_null() {
    let result = query_preview(
        "merged_permissive.parquet",
        &bytes("parquet/merged_permissive.parquet"),
        &query(Some(Filter::IsNull {
            column: "city".into(),
            negated: false,
        })),
    )
    .unwrap();
    assert_eq!(ids(&result), vec!["1", "2"]);
}

#[test]
fn selects_nested_columns() {
    let result = query_preview(
        "nested.parquet",
        &bytes("parquet/nested.parquet"),
        &Query {
            select: vec!["id".into(), "tags".into()],
            filter: None,
            offset: None,
            limit: None,
        },
    )
    .unwrap();
    assert_eq!(result.rows[0], vec!["1", "[1, 2, 3]"]);
}

#[test]
fn exports_csv_with_filter_and_projection() {
    let output = export_query(
        &bytes("parquet/people_snappy.parquet"),
        &Query {
            select: vec!["name".into()],
            filter: Some(cmp("age", Op::Gt, Literal::Int(30))),
            offset: None,
            limit: None,
        },
        "csv",
    )
    .unwrap();
    assert_eq!(output.row_count, 2);
    assert_eq!(output.column_count, 1);
    let text = String::from_utf8(output.bytes).unwrap();
    assert_eq!(text, "name\nCarol\nDan\n");
}

#[test]
fn exports_query_json() {
    let output = export_query(
        &bytes("parquet/people_snappy.parquet"),
        &Query {
            select: vec!["name".into()],
            filter: Some(cmp("age", Op::Gt, Literal::Int(30))),
            offset: None,
            limit: None,
        },
        "json",
    )
    .unwrap();
    let value: serde_json::Value = serde_json::from_slice(&output.bytes).unwrap();
    assert_eq!(value, serde_json::json!([{ "name": "Carol" }, { "name": "Dan" }]));
}

#[test]
fn prunes_row_groups_by_range() {
    let result = prune_row_groups(
        &bytes("parquet/multi_row_group.parquet"),
        &cmp("id", Op::Gt, Literal::Int(4)),
    )
    .unwrap();
    // ids 1..6 in row groups [1,2] [3,4] [5,6]
    assert_eq!(result.pruned, 2);
    assert_eq!(result.scanned, 1);
    assert!(result.has_statistics);
    assert!(!result.row_groups[0].can_match);
    assert!(!result.row_groups[1].can_match);
    assert!(result.row_groups[2].can_match);
}

#[test]
fn prune_reports_unknown_without_statistics() {
    // A projection-only filter column that has stats still prunes; a filter on a
    // column absent from the row group is conservative.
    let result = prune_row_groups(
        &bytes("parquet/multi_row_group.parquet"),
        &cmp("missing", Op::Eq, Literal::Int(1)),
    )
    .unwrap();
    assert_eq!(result.pruned, 0);
    assert!(result.row_groups.iter().all(|group| group.can_match));
}

#[test]
fn rejects_unknown_and_mismatched_columns() {
    let unknown = query_preview(
        PEOPLE,
        &bytes("parquet/people_snappy.parquet"),
        &query(Some(cmp("nope", Op::Eq, Literal::Int(1)))),
    )
    .unwrap_err();
    assert_eq!(unknown.code, "query-column");

    let mismatch = query_preview(
        PEOPLE,
        &bytes("parquet/people_snappy.parquet"),
        &query(Some(cmp("age", Op::Eq, Literal::Str("x".into())))),
    )
    .unwrap_err();
    assert_eq!(mismatch.code, "query-type");

    let bad_select = query_preview(
        PEOPLE,
        &bytes("parquet/people_snappy.parquet"),
        &Query {
            select: vec!["nope".into()],
            filter: None,
            offset: None,
            limit: None,
        },
    )
    .unwrap_err();
    assert!(
        bad_select.message.contains("nope"),
        "got: {}",
        bad_select.message
    );
}

// ---------------------------------------------------------------------------
// Audit regressions: unsigned stats, large i64 precision, inexact byte stats.
// ---------------------------------------------------------------------------

fn write_parquet(schema: Arc<Schema>, array: ArrayRef) -> Vec<u8> {
    let batch = RecordBatch::try_new(schema.clone(), vec![array]).unwrap();
    let props = WriterProperties::builder()
        .set_max_row_group_row_count(Some(2))
        .build();
    let mut bytes = Vec::new();
    let mut writer = ArrowWriter::try_new(&mut bytes, schema, Some(props)).unwrap();
    writer.write(&batch).unwrap();
    writer.close().unwrap();
    bytes
}

#[test]
fn prunes_unsigned_int32_with_unsigned_stats() {
    let schema = Arc::new(Schema::new(vec![Field::new("u", DataType::UInt32, false)]));
    let array = Arc::new(UInt32Array::from(vec![
        0u32,
        3_000_000_000,
        4_000_000_000,
        4_100_000_000,
    ])) as ArrayRef;
    let bytes = write_parquet(schema, array);

    let result = prune_row_groups(&bytes, &cmp("u", Op::Gt, Literal::Int(3_500_000_000))).unwrap();

    assert_eq!(result.pruned, 1);
    assert!(!result.row_groups[0].can_match);
    assert!(result.row_groups[1].can_match);
    assert_eq!(
        result.row_groups[1].columns[0].min.as_deref(),
        Some("4000000000")
    );
}

#[test]
fn keeps_large_i64_bounds_exact() {
    let schema = Arc::new(Schema::new(vec![Field::new("n", DataType::Int64, false)]));
    let array = Arc::new(Int64Array::from(vec![
        9_007_199_254_740_992i64,
        9_007_199_254_740_993i64,
    ])) as ArrayRef;
    let bytes = write_parquet(schema, array);

    let result =
        prune_row_groups(&bytes, &cmp("n", Op::Lt, Literal::Int(9_007_199_254_740_993))).unwrap();

    assert!(result.row_groups[0].can_match);
}

#[test]
fn accepts_exact_large_int_literals() {
    let schema = Arc::new(Schema::new(vec![Field::new("n", DataType::Int64, false)]));
    let array = Arc::new(Int64Array::from(vec![
        9_007_199_254_740_992i64,
        9_007_199_254_740_993i64,
    ])) as ArrayRef;
    let bytes = write_parquet(schema, array);

    let result = prune_row_groups(
        &bytes,
        &cmp("n", Op::Eq, Literal::IntString("9007199254740993".into())),
    )
    .unwrap();

    assert!(result.row_groups[0].can_match);

    let query = query_preview(
        "large.parquet",
        &bytes,
        &query(Some(cmp(
            "n",
            Op::Eq,
            Literal::IntString("9007199254740993".into()),
        ))),
    )
    .unwrap();
    assert_eq!(query.matched_rows, 1);
}

#[test]
fn does_not_prune_inexact_byte_array_stats() {
    let schema = Arc::new(Schema::new(vec![Field::new("s", DataType::Utf8, false)]));
    let array = Arc::new(StringArray::from(vec![
        "a".repeat(70),
        "a".repeat(100),
    ])) as ArrayRef;
    let bytes = write_parquet(schema, array);

    let result = prune_row_groups(&bytes, &cmp("s", Op::Eq, Literal::Str("a".repeat(70)))).unwrap();

    assert!(result.row_groups[0].can_match);
}
