import { dataset, open, save } from "../repositories/store";
import { small } from "./seed";
const db = open();
const command = process.argv[2];
if (command === "reset") {
  console.log("重置本地 Demo 数据并删除全部运行历史");
  save(db, small, true);
} else if (command === "seed") {
  if (dataset(db)) console.log("已有数据，未覆盖");
  else save(db, small);
}
console.log("数据库已就绪", db.name);
db.close();
