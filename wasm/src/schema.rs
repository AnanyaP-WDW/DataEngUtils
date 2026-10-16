use arrow_schema::SchemaRef;
use serde::Serialize;

use crate::format::dtype_label;
use crate::parquet::reader_builder;
use crate::types::{EngineError, EngineResult, FieldInfo};

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct FieldChange {
    pub name: String,
    pub from: String,
    pub to: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct NullableChange {
    pub name: String,
    pub from: bool,
    pub to: bool,
}

/// Difference between an "old" schema (A) and a "new" schema (B).
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct SchemaDiff {
    pub mode: String,
    /// Columns present only in B.
    pub added: Vec<FieldInfo>,
    /// Columns present only in A.
    pub removed: Vec<FieldInfo>,
    /// Same name, different type.
    pub retyped: Vec<FieldChange>,
    /// Same name, different nullability.
    pub nullable_changed: Vec<NullableChange>,
    /// Whether B is compatible with A under `mode`.
    pub compatible: bool,
    /// Human-readable breaking changes for the selected mode.
    pub reasons: Vec<String>,
}

fn read_schema(bytes: &[u8]) -> EngineResult<SchemaRef> {
    Ok(reader_builder(bytes)?.schema().clone())
}

fn field_info(schema: &SchemaRef, name: &str) -> FieldInfo {
    let field = schema.field_with_name(name).expect("field exists");
    FieldInfo {
        name: name.to_string(),
        dtype: dtype_label(field.data_type()),
        nullable: field.is_nullable(),
    }
}

/// Compare two Parquet schemas.
///
/// - `backward`: can a reader that expects A read data written with B?
/// - `forward`: can a reader that expects B read data written with A?
/// - `none`: report the diff only.
pub fn compare_parquet_schemas(a: &[u8], b: &[u8], mode: &str) -> EngineResult<SchemaDiff> {
    let a_schema = read_schema(a)?;
    let b_schema = read_schema(b)?;

    let a_names: Vec<String> = a_schema.fields().iter().map(|f| f.name().clone()).collect();
    let b_names: Vec<String> = b_schema.fields().iter().map(|f| f.name().clone()).collect();

    let added: Vec<FieldInfo> = b_names
        .iter()
        .filter(|name| !a_names.contains(name))
        .map(|name| field_info(&b_schema, name))
        .collect();
    let removed: Vec<FieldInfo> = a_names
        .iter()
        .filter(|name| !b_names.contains(name))
        .map(|name| field_info(&a_schema, name))
        .collect();

    let mut retyped = Vec::new();
    let mut nullable_changed = Vec::new();
    for name in a_names.iter().filter(|name| b_names.contains(name)) {
        let a_field = a_schema.field_with_name(name).expect("field");
        let b_field = b_schema.field_with_name(name).expect("field");
        let a_type = dtype_label(a_field.data_type());
        let b_type = dtype_label(b_field.data_type());
        if a_type != b_type {
            retyped.push(FieldChange {
                name: name.clone(),
                from: a_type,
                to: b_type,
            });
        }
        if a_field.is_nullable() != b_field.is_nullable() {
            nullable_changed.push(NullableChange {
                name: name.clone(),
                from: a_field.is_nullable(),
                to: b_field.is_nullable(),
            });
        }
    }

    let loosened: Vec<&NullableChange> = nullable_changed.iter().filter(|c| !c.from && c.to).collect();
    let tightened: Vec<&NullableChange> = nullable_changed.iter().filter(|c| c.from && !c.to).collect();

    let mut reasons: Vec<String> = Vec::new();
    let compatible = match mode {
        "backward" => {
            for field in &removed {
                reasons.push(format!("column \"{}\" was removed", field.name));
            }
            for change in &retyped {
                reasons.push(format!(
                    "column \"{}\" type changed {} → {}",
                    change.name, change.from, change.to
                ));
            }
            for change in &loosened {
                reasons.push(format!("column \"{}\" became nullable", change.name));
            }
            removed.is_empty() && retyped.is_empty() && loosened.is_empty()
        }
        "forward" => {
            for field in &added {
                reasons.push(format!("new column \"{}\"", field.name));
            }
            for change in &retyped {
                reasons.push(format!(
                    "column \"{}\" type changed {} → {}",
                    change.name, change.from, change.to
                ));
            }
            for change in &tightened {
                reasons.push(format!("column \"{}\" became required", change.name));
            }
            added.is_empty() && retyped.is_empty() && tightened.is_empty()
        }
        "none" => {
            added.is_empty()
                && removed.is_empty()
                && retyped.is_empty()
                && nullable_changed.is_empty()
        }
        other => {
            return Err(EngineError::new(
                "schema-mode",
                format!("Unsupported mode: {other}"),
            ))
        }
    };

    Ok(SchemaDiff {
        mode: mode.to_string(),
        added,
        removed,
        retyped,
        nullable_changed,
        compatible,
        reasons,
    })
}
