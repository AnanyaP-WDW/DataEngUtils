use std::collections::{HashMap, HashSet};

use arrow_array::cast::AsArray;
use arrow_array::types::{Date32Type, Float64Type};
use arrow_array::{Array, ArrayRef, RecordBatch};
use arrow_cast::cast;
use arrow_schema::DataType;
use arrow_select::concat::concat_batches;
use serde::Serialize;

use crate::format::{date32_label, dtype_label};
use crate::parquet::{ensure_decode_budget, is_nested_dtype, reader_builder};
use crate::types::{err, EngineResult};

const DISTINCT_CAP: usize = 100_000;
const HISTOGRAM_BINS: usize = 20;
const TOP_K: usize = 10;

#[derive(Debug, Clone, Serialize)]
pub struct ValueCount {
    pub value: String,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct Histogram {
    pub min: f64,
    pub max: f64,
    pub bins: Vec<usize>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ColumnProfile {
    pub name: String,
    pub dtype: String,
    pub count: usize,
    pub null_count: usize,
    pub null_percent: f64,
    pub distinct: Option<usize>,
    pub distinct_capped: bool,
    pub min: Option<String>,
    pub max: Option<String>,
    pub mean: Option<f64>,
    pub stddev: Option<f64>,
    pub histogram: Option<Histogram>,
    pub top_values: Option<Vec<ValueCount>>,
    pub supported: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProfileResult {
    pub columns: Vec<ColumnProfile>,
    pub total_rows: usize,
    pub sampled_rows: usize,
    pub sampled: bool,
}

/// Profile every column. `sample_cap == 0` profiles all rows; otherwise the
/// first `sample_cap` rows are used (deterministic), and `sampled` is set.
pub fn profile_parquet(bytes: &[u8], sample_cap: usize) -> EngineResult<ProfileResult> {
    let builder = reader_builder(bytes)?;
    ensure_decode_budget(builder.metadata())?;
    let schema = builder.schema().clone();
    let reader = builder.build().map_err(|error| err("parquet-read", error))?;
    let batches: Vec<RecordBatch> = reader
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| err("parquet-read", error))?;

    let total_rows: usize = batches.iter().map(RecordBatch::num_rows).sum();
    let cap = if sample_cap == 0 { usize::MAX } else { sample_cap };

    let mut remaining = cap;
    let mut sampled_batches = Vec::new();
    for batch in &batches {
        if remaining == 0 {
            break;
        }
        if batch.num_rows() <= remaining {
            remaining -= batch.num_rows();
            sampled_batches.push(batch.clone());
        } else {
            sampled_batches.push(batch.slice(0, remaining));
            remaining = 0;
        }
    }

    let sampled_rows: usize = sampled_batches.iter().map(RecordBatch::num_rows).sum();
    let merged = if sampled_batches.is_empty() {
        return Ok(ProfileResult {
            columns: schema
                .fields()
                .iter()
                .map(|field| empty_profile(field.name(), field.data_type()))
                .collect(),
            total_rows,
            sampled_rows,
            sampled: total_rows > sampled_rows,
        });
    } else {
        concat_batches(&schema, &sampled_batches).map_err(|error| err("profile-concat", error))?
    };

    let columns = schema
        .fields()
        .iter()
        .enumerate()
        .map(|(index, field)| profile_column(field.name(), merged.column(index)))
        .collect();

    Ok(ProfileResult {
        columns,
        total_rows,
        sampled_rows,
        sampled: total_rows > sampled_rows,
    })
}

fn base_profile(name: &str, dtype: &DataType, count: usize, null_count: usize) -> ColumnProfile {
    ColumnProfile {
        name: name.to_string(),
        dtype: dtype_label(dtype),
        count,
        null_count,
        null_percent: if count == 0 {
            0.0
        } else {
            (null_count as f64 / count as f64) * 100.0
        },
        distinct: None,
        distinct_capped: false,
        min: None,
        max: None,
        mean: None,
        stddev: None,
        histogram: None,
        top_values: None,
        supported: true,
    }
}

fn empty_profile(name: &str, dtype: &DataType) -> ColumnProfile {
    let mut profile = base_profile(name, dtype, 0, 0);
    profile.supported = !is_nested_dtype(dtype);
    profile
}

fn profile_column(name: &str, array: &ArrayRef) -> ColumnProfile {
    let mut profile = base_profile(name, array.data_type(), array.len(), array.null_count());
    let dtype = array.data_type();

    if is_nested_dtype(dtype) {
        profile.supported = false;
        return profile;
    }

    if dtype.is_numeric() {
        numeric_profile(&mut profile, array);
    } else if matches!(dtype, DataType::Utf8 | DataType::LargeUtf8 | DataType::Utf8View) {
        string_profile(&mut profile, array);
    } else if dtype == &DataType::Boolean {
        boolean_profile(&mut profile, array);
    } else if dtype == &DataType::Date32 {
        date_profile(&mut profile, array);
    } else {
        profile.supported = false;
    }

    profile
}

fn numeric_profile(profile: &mut ColumnProfile, array: &ArrayRef) {
    let Ok(floats) = cast(array, &DataType::Float64) else {
        profile.supported = false;
        return;
    };
    let values: Vec<f64> = floats
        .as_primitive::<Float64Type>()
        .iter()
        .flatten()
        .collect();
    if values.is_empty() {
        return;
    }

    let min = values.iter().copied().fold(f64::INFINITY, f64::min);
    let max = values.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    profile.min = Some(format!("{min}"));
    profile.max = Some(format!("{max}"));

    let n = values.len() as f64;
    let mean = values.iter().sum::<f64>() / n;
    let variance = values.iter().map(|value| value * value).sum::<f64>() / n - mean * mean;
    profile.mean = Some(mean);
    profile.stddev = Some(variance.max(0.0).sqrt());
    profile.histogram = Some(histogram(&values, min, max));

    let mut set: HashSet<u64> = HashSet::new();
    for value in &values {
        set.insert(value.to_bits());
        if set.len() >= DISTINCT_CAP {
            profile.distinct = Some(DISTINCT_CAP);
            profile.distinct_capped = true;
            return;
        }
    }
    profile.distinct = Some(set.len());
}

fn string_profile(profile: &mut ColumnProfile, array: &ArrayRef) {
    let Ok(text) = cast(array, &DataType::Utf8) else {
        profile.supported = false;
        return;
    };
    let values: Vec<&str> = text.as_string::<i32>().iter().flatten().collect();
    if values.is_empty() {
        return;
    }

    profile.min = values.iter().copied().min().map(str::to_string);
    profile.max = values.iter().copied().max().map(str::to_string);

    let mut set: HashSet<&str> = HashSet::new();
    let mut counts: HashMap<&str, usize> = HashMap::new();
    let mut capped = false;
    for value in &values {
        if set.len() < DISTINCT_CAP {
            set.insert(value);
        } else {
            capped = true;
        }
        *counts.entry(value).or_insert(0) += 1;
    }
    profile.distinct = Some(set.len());
    profile.distinct_capped = capped;
    profile.top_values = Some(top_values(counts));
}

fn boolean_profile(profile: &mut ColumnProfile, array: &ArrayRef) {
    let values = array.as_boolean();
    let mut true_count = 0usize;
    let mut false_count = 0usize;
    for value in values.iter().flatten() {
        if value {
            true_count += 1;
        } else {
            false_count += 1;
        }
    }
    let mut top = Vec::new();
    if true_count > 0 {
        top.push(ValueCount { value: "true".to_string(), count: true_count });
    }
    if false_count > 0 {
        top.push(ValueCount { value: "false".to_string(), count: false_count });
    }
    profile.distinct = Some(top.len());
    profile.top_values = Some(top);
}

fn date_profile(profile: &mut ColumnProfile, array: &ArrayRef) {
    let days: Vec<i32> = array.as_primitive::<Date32Type>().iter().flatten().collect();
    if days.is_empty() {
        return;
    }
    let min = days.iter().copied().min().unwrap_or(0);
    let max = days.iter().copied().max().unwrap_or(0);
    profile.min = Some(date32_label(min));
    profile.max = Some(date32_label(max));
    let values: Vec<f64> = days.iter().map(|day| f64::from(*day)).collect();
    profile.histogram = Some(histogram(&values, f64::from(min), f64::from(max)));
    profile.distinct = Some(days.iter().copied().collect::<HashSet<i32>>().len());
}

fn histogram(values: &[f64], min: f64, max: f64) -> Histogram {
    let mut bins = vec![0usize; HISTOGRAM_BINS];
    let range = max - min;
    for value in values {
        let index = if range <= 0.0 {
            0
        } else {
            (((value - min) / range) * HISTOGRAM_BINS as f64) as usize
        }
        .min(HISTOGRAM_BINS - 1);
        bins[index] += 1;
    }
    Histogram { min, max, bins }
}

fn top_values(counts: HashMap<&str, usize>) -> Vec<ValueCount> {
    let mut entries: Vec<(&str, usize)> = counts.into_iter().collect();
    entries.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(b.0)));
    entries
        .into_iter()
        .take(TOP_K)
        .map(|(value, count)| ValueCount {
            value: value.to_string(),
            count,
        })
        .collect()
}
