import { useState } from "react";
import { api, type Task } from "../api";
import { Table } from "../components/common";
import {
  schema,
  issues,
  labels,
  parse,
  split,
  type Data,
} from "../../../shared/model";
const fields = {
  rules: ["year", "L", "G1", "delta"],
  schools: ["id", "name", "track", "total", "second"],
  middles: ["id", "name"],
  students: ["id", "name", "middle", "score", "tie"],
  plans: ["id", "school", "batch", "middle", "quota", "line"],
  qualifications: ["id", "school", "student", "qualified", "rank"],
  preferences: ["student", "batch", "choices"],
};
type Group = keyof typeof fields;
type Row = Record<string, string | number | boolean | string[]>;
const blank: Data = {
  rules: { year: 2026, L: 600, G1: 720, delta: 40 },
  schools: [],
  middles: [],
  plans: [],
  students: [],
  preferences: [],
  qualifications: [],
};
/** 使用下拉框维护关联编号，志愿按输入顺序保存。 */
export function Editor({
  data,
  save,
  task,
  dirty,
}: {
  data: Data | null;
  save: (d: Data) => Promise<void>;
  task: Task;
  dirty: (v: boolean) => void;
}) {
  const [d, set] = useState(data ?? blank);
  const [group, select] = useState<Group>("students");
  const [edit, index] = useState<number | null>(null);
  const [error, warn] = useState("");
  const [search, query] = useState("");
  const rows: Row[] = group === "rules" ? [d.rules] : d[group];
  const errors = issues(d);
  const names = fields[group];
  const references: Record<string, { id: string; name: string }[]> = {
    school: d.schools,
    middle: d.middles,
    student: d.students,
  };
  /** 草稿在页面内保留，可跨表修正关联后一次提交。 */
  function update(next: Data) {
    set(next);
    dirty(true);
    index(null);
    warn("");
  }
  /** 用本地结构校验拦截无效字段和重复编号。 */
  function apply(form: HTMLFormElement) {
    const row: Row = {};
    for (const [k, v] of new FormData(form)) {
      const value = String(v).trim();
      if (!value && ["line", "middle"].includes(k) && group === "plans")
        continue;
      row[k] =
        k === "qualified"
          ? value === "是"
          : k === "choices"
            ? value.split(/[,，\s]+/)
            : ["id", "name", "middle", "school", "student"].includes(k)
              ? value
              : Number(value);
    }
    const next = structuredClone(d);
    if (group === "rules") Object.assign(next.rules, row);
    else (next[group] as Row[])[edit!] = row;
    const valid = schema.safeParse(next);
    if (!valid.success) {
      warn(
        valid.error.issues
          .map(
            (e) =>
              (labels[String(e.path.at(-1))] || "字段") +
              " 不合法，请检查编号、整数范围与必填项",
          )
          .join("，"),
      );
      return;
    }
    if (row.id && rows.some((r, i) => r.id === row.id && i !== edit)) {
      warn("编号重复");
      return;
    }
    update(valid.data);
  }
  /** 导入前给出完整校验信息并保留当前持久化数据。 */
  async function load(file?: File) {
    let input: unknown;
    if (file) {
      const text = await file.text();
      try {
        input = JSON.parse(text);
      } catch {
        throw Error("文件不是有效的 JSON 数据集");
      }
    } else input = await api("demo/large");
    const next = parse(input);
    if (confirm("替换页面草稿？点击保存全部后才会写入数据库。")) update(next);
  }
  return (
    <>
      <div className="bar">
        <label className="button">
          导入 JSON
          <input
            hidden
            type="file"
            accept=".json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) task(() => load(file));
            }}
          />
        </label>
        {data && <a href="/api/dataset/export">导出已保存 JSON</a>}
        <button onClick={() => task(() => load())}>生成千人样例</button>
        <button
          className="primary push"
          disabled={!!errors.length || edit !== null}
          onClick={() => task(() => save(d))}
        >
          保存全部
        </button>
      </div>
      <p>
        只录入虚构资料。跨表修改暂存为草稿，保存全部后生效。编号仅用字母、数字、短横线或下划线。
      </p>
      <div className="tabs">
        {(Object.keys(fields) as Group[]).map((k) => (
          <button
            className={k === group ? "active" : ""}
            key={k}
            onClick={() => {
              select(k);
              index(null);
              warn("");
              query("");
            }}
          >
            {labels[k]}
          </button>
        ))}
      </div>
      {errors.length > 0 && <div className="alert">{errors.join("\n")}</div>}
      <div className="bar">
        <h2>
          {labels[group]} · {rows.length}
        </h2>
        {group !== "rules" && (
          <>
            <input
              placeholder="搜索编号或名称"
              value={search}
              onChange={(e) => query(e.target.value)}
            />
            <button
              className="push"
              onClick={() => {
                index(rows.length);
                warn("");
              }}
            >
              ＋ 新增{labels[group]}
            </button>
          </>
        )}
      </div>
      {group === "plans" && (
        <>
          <p>
            仅二批绑定初中。一、二批控制线可留空沿用 L，统招统一使用
            L。以下为各校草稿合计。
          </p>
          <Table
            head={[
              "高中",
              "总计划",
              "一批",
              "二批合计 / 应分配",
              "三批",
              "四批",
              "按比例建议（一 / 二 / 三，含自招）",
            ]}
            rows={d.schools.map((s) => {
              const totals = [1, 2, 3, 4].map((b) =>
                d.plans
                  .filter((p) => p.school === s.id && p.batch === b)
                  .reduce((n, p) => n + p.quota, 0),
              );
              const parts = split(s.total, true);
              return [
                s.id + " " + s.name,
                s.total,
                totals[0],
                totals[1] + " / " + s.second,
                totals[2],
                totals[3],
                s.track === 3 ? Object.values(parts).join(" / ") : "—",
              ];
            })}
          />
        </>
      )}
      {group === "preferences" && (
        <p>按优先顺序输入高中编号，以逗号分隔。每批上限依次为 1、3、6、6。</p>
      )}
      {edit !== null && (
        <form
          key={group + edit}
          onSubmit={(e) => {
            e.preventDefault();
            apply(e.currentTarget);
          }}
        >
          {names.map((k) => {
            const v = rows[edit]?.[k];
            const options =
              k === "qualified"
                ? ["是", "否"]
                : k === "track"
                  ? ["3", "4"]
                  : k === "batch"
                    ? ["1", "2", "3", "4"]
                    : references[k]?.map((r) => r.id);
            const required =
              group !== "plans" || !["middle", "line"].includes(k);
            return (
              <label key={k}>
                {labels[k]}
                {options ? (
                  <select
                    required={required}
                    name={k}
                    defaultValue={
                      typeof v === "boolean"
                        ? v
                          ? "是"
                          : "否"
                        : String(v ?? "")
                    }
                  >
                    <option value="">请选择</option>
                    {options.map((o, i) => (
                      <option key={o} value={o}>
                        {o} {references[k]?.[i]?.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    required={required}
                    name={k}
                    type={
                      ["name", "id", "choices"].includes(k) ? "text" : "number"
                    }
                    defaultValue={String(v ?? "")}
                  />
                )}
              </label>
            );
          })}
          <button className="primary">应用到草稿</button>
          <button type="button" onClick={() => index(null)}>
            取消
          </button>
          {error && <div className="alert">{error}</div>}
        </form>
      )}
      <Table
        key={group + search}
        head={[...names.map((k) => labels[k]), "操作"]}
        rows={rows.flatMap((row, i) =>
          Object.values(row).join(" ").includes(search)
            ? [
                [
                  ...names.map((k) =>
                    typeof row[k] === "boolean"
                      ? row[k]
                        ? "是"
                        : "否"
                      : Array.isArray(row[k])
                        ? row[k].join(" → ")
                        : row[k],
                  ),
                  <>
                    <button
                      className="link"
                      onClick={() => {
                        index(i);
                        warn("");
                        window.scrollTo(0, 0);
                      }}
                    >
                      编辑
                    </button>
                    {group !== "rules" && (
                      <button
                        className="link danger"
                        onClick={() => {
                          if (confirm("从草稿删除本条记录？")) {
                            const next = structuredClone(d);
                            next[group].splice(i, 1);
                            update(next);
                          }
                        }}
                      >
                        删除
                      </button>
                    )}
                  </>,
                ],
              ]
            : [],
        )}
      />
    </>
  );
}
