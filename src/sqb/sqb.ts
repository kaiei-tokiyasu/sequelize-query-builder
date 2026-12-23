import {
  Attributes,
  FindAndCountOptions,
  FindAttributeOptions,
  Op,
  Order,
} from "sequelize";
import { DateMatchType, NumberMatchType, TextMatchType } from "./sqb.type.js";

const mapMatchTypeToEnum = (
  matchType: string,
): TextMatchType | NumberMatchType | DateMatchType | null => {
  if (Object.values(TextMatchType).includes(matchType as TextMatchType))
    return matchType as TextMatchType;
  if (Object.values(NumberMatchType).includes(matchType as NumberMatchType))
    return matchType as NumberMatchType;
  if (Object.values(DateMatchType).includes(matchType as DateMatchType))
    return matchType as DateMatchType;
  return null;
};
const containsLetter = (str: string): boolean => /[a-zA-Z]/.test(str);
const isValidNumber = (str: string): boolean =>
  !isNaN(Number(str)) && !isNaN(parseFloat(str));
const isValidDate = (str: string): boolean => !isNaN(Date.parse(str));
export class SequelizeQueryBuilder {
  static handlePagination(page: number, limit: number) {
    return { offset: (page - 1) * limit, limit: limit };
  }

  private static buildTextCondition(
    keywords: string,
    matchType: TextMatchType,
  ) {
    switch (matchType) {
      case TextMatchType.EXACT:
        return { [Op.eq]: keywords };
      case TextMatchType.PREFIX:
        return { [Op.like]: `${keywords}%` };
      case TextMatchType.SUBSTRING_CASE_SENSITIVE:
        return { [Op.like]: `%${keywords}%` };
      case TextMatchType.SUBSTRING_CASE_INSENSITIVE:
        return { [Op.iLike]: `%${keywords}%` };
      case TextMatchType.ENDS_WITH:
        return { [Op.like]: `%${keywords}` };
      default:
        return { [Op.iLike]: `%${keywords}%` };
    }
  }
  private static buildNumberCondition(
    keywords: number,
    matchType: NumberMatchType,
  ) {
    switch (matchType) {
      case NumberMatchType.EXACT:
        return { [Op.eq]: keywords };
      case NumberMatchType.GREATER_THAN:
        return { [Op.gt]: keywords };
      case NumberMatchType.LESS_THAN:
        return { [Op.lt]: keywords };
      case NumberMatchType.GREATER_THAN_EQUAL:
        return { [Op.gte]: keywords };
      case NumberMatchType.LESS_THAN_EQUAL:
        return { [Op.lte]: keywords };
      default:
        return { [Op.eq]: keywords };
    }
  }
  private static buildDateCondition(keywords: any, matchType: DateMatchType) {
    const date = new Date(keywords);
    switch (matchType) {
      case DateMatchType.EXACT:
        return { [Op.eq]: date };
      case DateMatchType.BEFORE:
        return { [Op.lt]: date };
      case DateMatchType.AFTER:
        return { [Op.gt]: date };
      case DateMatchType.BETWEEN:
        if (Array.isArray(keywords) && keywords.length === 2) {
          const [start, end] = keywords.map((d: string) => new Date(d));
          return { [Op.between]: [start, end] };
        }
        return {};
      case DateMatchType.PREFIX:
      case DateMatchType.SUBSTRING_CASE_SENSITIVE:
      case DateMatchType.SUBSTRING_CASE_INSENSITIVE:
        return { [Op.gte]: date };
      default:
        return { [Op.gte]: date };
    }
  }
  private static setMatchCondition(
    keyword: any,
    datatype: string,
    matchTypeEnum?: any,
  ) {
    let condition: any = null;
    const isTextSearch = typeof keyword === "string" && containsLetter(keyword);
    const isNumberSearch = isValidNumber(keyword);
    const isDateSearch = isValidDate(keyword);

    switch (datatype) {
      case "STRING":
        if (isTextSearch)
          condition = this.buildTextCondition(
            keyword,
            matchTypeEnum as TextMatchType,
          );
        break;
      case "NUMBER":
        if (isNumberSearch)
          condition = this.buildNumberCondition(
            Number(keyword),
            matchTypeEnum as NumberMatchType,
          );
        break;
      case "DATE":
        if (isDateSearch)
          condition = this.buildDateCondition(
            keyword,
            matchTypeEnum as DateMatchType,
          );
        break;
    }
    return condition;
  }
  public static handleSearchConditions(
    keyword: any,
    cols: string[] | undefined,
    modelAttributes: Record<string, any>,
    matchTypeEnum?: any,
  ) {
    if (
      keyword == null ||
      keyword == undefined ||
      cols === undefined ||
      (cols !== undefined && cols.length === 0)
    )
      return {};
    const conditions: Record<string, any> = {};

    for (const col of cols) {
      if (col === undefined) continue;

      let column = col;
      if (column.includes("."))
        column = col.split(".").pop()?.replace("$", "") || col;
      if (modelAttributes[col] === undefined) {
        throw new Error(`there is no ${col} in ${modelAttributes}`);
        continue;
      }
      const dataType = modelAttributes[col].type.constructor.name;

      const matchCondition = this.setMatchCondition(
        keyword,
        dataType,
        matchTypeEnum,
      );

      if (!matchCondition) continue;
      else conditions[column] = matchCondition;
    }
    const result = conditions;
    return result;
  }
  private static isValidJoinList(str: unknown) {
    const REGEX = /^[a-zA-Z0-9_-]+$/;
    const MAX_CHAR = 100;
    const MAX_LIST = 10;
    if (typeof str !== "string") return null;
    if (str.length === 0 || str.length > MAX_CHAR) return null;

    const list = str.split(",");
    if (list.length > MAX_LIST) return null;

    if (list.every((p) => REGEX.test(p.trim()))) return list;
    return null;
  }
  private static async handleSearchIncludeConditions(
    includeList: string[],
    includeMap: Record<string, any>,
    keywords: any,
  ) {
    const list: any[] = [];

    await Promise.all(
      includeList.map(async (key: string) => {
        const include = includeMap[key];
        if (include === undefined) return;
        const modelAttributes = include.model.getAttributes();
        const columns = this.setModelAttributes(modelAttributes);
        const tbl = { ...include };
        if (tbl.include) {
          const nestedKeys = tbl.include.map((inc: any) => inc.as);
          const newIncludeMap: Record<string, any> = {};
          tbl.include.map((item: any) => {
            const newAs = `${key}.${item.as}`;
            return (newIncludeMap[item.as] = { ...item, as: newAs });
          });
          const nestedConditions = await this.handleSearchIncludeConditions(
            nestedKeys,
            newIncludeMap,
            keywords,
          );
          if (nestedConditions && nestedConditions.length > 0)
            list.push(...nestedConditions);
        }
        if (keywords) {
          const includeSearchCondition = this.handleSearchConditions(
            keywords,
            columns,
            modelAttributes,
          );
          if (
            includeSearchCondition &&
            Object.keys(includeSearchCondition).length > 0
          )
            list.push(includeSearchCondition);
        }
      }),
    );
    return list;
  }

  public static async handleFilterConditions(
    data: {
      label: string;
      keyword: string;
      column: string;
      operator: string;
    }[],
    includeMap: Record<string, any>,
    modelAttributes: Record<string, any>,
  ) {
    if (!data?.length) return {};
    const conditions: Record<string, any> = {};
    for (const item of data) {
      const { keyword, column, operator } = item;
      let col = column;
      let model: string | undefined;
      let dataType = "STRING";
      if (column.includes(".")) {
        const split = col.split(".");
        model = split[0].replace("$", "");
        if (split.length - 2 > 0)
          model = split[split.length - 2].replace("$", "");
        col = split[split.length - 1].replace("$", "");
      }
      if (column.includes(".") && model) {
        const include = includeMap[model];
        if (include === undefined) return;
        const modelAttributes = include.model.getAttributes();
        if (modelAttributes[col] === undefined) continue;
        dataType = modelAttributes[col].type.constructor.name;
      }
      const matchCondition = this.setMatchCondition(
        keyword,
        dataType,
        operator,
      );
      if (matchCondition === null) continue;
      if (!conditions[column]) {
        conditions[column] = { [Op.or]: [matchCondition] };
      } else {
        conditions[column][Op.or].push(matchCondition);
      }
    }
    const result = conditions;
    return result;
  }
  public static setModelAttributes(rawModelAttributes: object) {
    return Object.entries(rawModelAttributes).map(([keys, _val]) => {
      return keys;
    });
  }
  public static async handleQueries(
    queries: {
      keyword: string | number | undefined | null;
      page: number;
      limit: number;
      order: Order | undefined;
      paranoid: boolean;
      searchColumn: string[] | undefined;
      attributes: FindAttributeOptions;
    },
    modelAttributes: object,
    filterQueries?:
      | { label: string; keyword: string; column: string; operator: string }[]
      | undefined,
    includeList?: string | undefined,
    includeMap?: Record<string, any> | undefined,
  ) {
    const tableColumns = this.setModelAttributes(modelAttributes);
    const searchColumn =
      queries.searchColumn === undefined || queries.searchColumn.length === 0
        ? tableColumns
        : queries.searchColumn;
    const searchCondition = this.handleSearchConditions(
      queries.keyword,
      searchColumn,
      modelAttributes,
    );
    let includeListSearchCondition: any[] = [];
    if (includeList && includeMap && queries.keyword) {
      const cleanList = this.isValidJoinList(includeList);
      if (cleanList !== null)
        includeListSearchCondition = await this.handleSearchIncludeConditions(
          cleanList,
          includeMap,
          modelAttributes,
        );
    }
    const combineSearch =
      includeList && queries.keyword
        ? {
            [Op.or]: {
              ...searchCondition,
              ...Object.assign({}, ...includeListSearchCondition),
            },
          }
        : Object.keys(searchCondition).length > 0
          ? { [Op.or]: searchCondition }
          : {};

    let filterCondition = {};

    if (filterQueries && filterQueries.length > 0 && includeMap) {
      filterCondition = this.handleFilterConditions(
        filterQueries,
        includeMap,
        modelAttributes,
      );
    }
    const condition = [combineSearch, filterCondition];
    let whereCondition = {
      [Op.and]: condition,
    };
    const pagination = this.handlePagination(queries.page, queries.limit);

    let paranoidFlag = true;
    const paranoidCondition = queries.paranoid;
    const showOnlyDeleted = { deletedAt: { [Op.not]: null } };

    if (paranoidCondition) {
      condition.push(showOnlyDeleted);
      paranoidFlag = false;
    }
    const ormQuery: FindAndCountOptions = {
      where: whereCondition,
      limit: pagination.limit,
      offset: pagination.offset,
      order: queries.order,
      attributes: queries.attributes,
    };
    return ormQuery;
  }
}

export { mapMatchTypeToEnum };
