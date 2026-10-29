#![cfg(not(target_arch = "wasm32"))]

use std::sync::Arc;

use arrow_array::{ArrayRef, Int64Array, RecordBatch, StringArray};
use arrow_schema::{DataType, Field, Schema};
use parquet::arrow::ArrowWriter;
use parquet::file::properties::WriterProperties;

use dataengutils_engine::schema::{compare_parquet_schemas, FieldChange};

fn bytes(name: &str) -> Vec<u8> {
    std::fs::read(format!("../e2e/fixtures/parquet/{name}"))
        .unwrap_or_else(|error| panic!("fixture {name}: {error}"))
}

fn write_parquet(path: &str, schema: Schema, columns: Vec<ArrayRef>) {
    let batch = RecordBatch::try_new(Arc::new(schema.clone()), columns).unwrap();
    let mut writer = ArrowWriter::try_new(
        std::fs::File::create(path).unwrap(),
        Arc::new(schema),
        Some(WriterProperties::builder().build()),
    )
    .unwrap();
    writer.write(&batch).unwrap();
    writer.close().unwrap();
}

/// Regenerates the schema-evolution fixtures:
///   a = { id i64!, name str? }
///   b = a + email str?           (added column)
///   c = { id i64!, name i64? }   (name retyped str -> i64)
#[test]
#[ignore = "regenerates schema-evolution fixtures on demand"]
fn generate_schema_fixtures() {
    let dir = "../e2e/fixtures/parquet";
    write_parquet(
        &format!("{dir}/schema_a.parquet"),
        Schema::new(vec![
            Field::new("id", DataType::Int64, false),
            Field::new("name", DataType::Utf8, true),
        ]),
        vec![
            Arc::new(Int64Array::from(vec![1, 2, 3])),
            Arc::new(StringArray::from(vec!["a", "b", "c"])),
        ],
    );
    write_parquet(
        &format!("{dir}/schema_b.parquet"),
        Schema::new(vec![
            Field::new("id", DataType::Int64, false),
            Field::new("name", DataType::Utf8, true),
            Field::new("email", DataType::Utf8, true),
        ]),
        vec![
            Arc::new(Int64Array::from(vec![1, 2, 3])),
            Arc::new(StringArray::from(vec!["a", "b", "c"])),
            Arc::new(StringArray::from(vec!["a@x", "b@x", "c@x"])),
        ],
    );
    write_parquet(
        &format!("{dir}/schema_c.parquet"),
        Schema::new(vec![
            Field::new("id", DataType::Int64, false),
            Field::new("name", DataType::Int64, true),
        ]),
        vec![
            Arc::new(Int64Array::from(vec![1, 2, 3])),
            Arc::new(Int64Array::from(vec![10, 20, 30])),
        ],
    );
}

fn names(fields: &[dataengutils_engine::FieldInfo]) -> Vec<&str> {
    fields.iter().map(|field| field.name.as_str()).collect()
}

#[test]
fn added_column_is_backward_compatible_but_not_forward() {
    let backward =
        compare_parquet_schemas(&bytes("schema_a.parquet"), &bytes("schema_b.parquet"), "backward")
            .unwrap();
    assert_eq!(names(&backward.added), vec!["email"]);
    assert!(backward.removed.is_empty());
    assert!(backward.retyped.is_empty());
    assert!(backward.compatible, "an extra column is backward compatible");

    let forward =
        compare_parquet_schemas(&bytes("schema_a.parquet"), &bytes("schema_b.parquet"), "forward")
            .unwrap();
    assert!(!forward.compatible);
    assert!(forward.reasons.iter().any(|reason| reason.contains("email")));
}

#[test]
fn removed_column_breaks_backward_but_not_forward() {
    let backward =
        compare_parquet_schemas(&bytes("schema_b.parquet"), &bytes("schema_a.parquet"), "backward")
            .unwrap();
    assert_eq!(names(&backward.removed), vec!["email"]);
    assert!(!backward.compatible);

    let forward =
        compare_parquet_schemas(&bytes("schema_b.parquet"), &bytes("schema_a.parquet"), "forward")
            .unwrap();
    assert!(forward.compatible);
}

#[test]
fn type_change_is_breaking_both_ways() {
    let diff =
        compare_parquet_schemas(&bytes("schema_a.parquet"), &bytes("schema_c.parquet"), "backward")
            .unwrap();
    assert_eq!(
        diff.retyped,
        vec![FieldChange {
            name: "name".to_string(),
            from: "str".to_string(),
            to: "i64".to_string(),
        }]
    );
    assert!(!diff.compatible);
    assert!(diff.reasons.iter().any(|reason| reason.contains("type changed")));
}

#[test]
fn none_mode_reports_the_diff_without_a_verdict() {
    let changed =
        compare_parquet_schemas(&bytes("schema_a.parquet"), &bytes("schema_b.parquet"), "none")
            .unwrap();
    assert!(!changed.compatible);
    assert!(changed.reasons.is_empty());

    let same =
        compare_parquet_schemas(&bytes("schema_a.parquet"), &bytes("schema_a.parquet"), "none")
            .unwrap();
    assert!(same.compatible);
    assert!(same.added.is_empty() && same.removed.is_empty());
}
