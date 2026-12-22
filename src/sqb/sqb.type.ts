export enum TextMatchType {
  EXACT = "exact",
  PREFIX = "prefix",
  SUBSTRING_CASE_SENSITIVE = "substring-case-sensitive",
  SUBSTRING_CASE_INSENSITIVE = "substring-case-insensitive",
  ENDS_WITH = "ends-with",
  CONTAINS = "contains",
}

export enum NumberMatchType {
  EXACT = "exact",
  GREATER_THAN = "greater-than",
  LESS_THAN = "less-than",
  GREATER_THAN_EQUAL = "greater-than-equal",
  LESS_THAN_EQUAL = "less-than-equal",
}

export enum DateMatchType {
  EXACT = "exact",
  BEFORE = "before",
  AFTER = "after",
  BETWEEN = "between",
  PREFIX = "prefix",
  SUBSTRING_CASE_SENSITIVE = "substring-case-sensitive",
  SUBSTRING_CASE_INSENSITIVE = "substring-case-insensitive",
}
