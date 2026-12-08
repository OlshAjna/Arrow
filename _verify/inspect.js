const fs = require("fs");
const files = fs
  .readdirSync("../assets/resources/levels")
  .filter((f) => f.startsWith("level-0") && f.endsWith(".json"))
  .sort();

for (const file of files) {
  const level = JSON.parse(
    fs.readFileSync(`../assets/resources/levels/${file}`, "utf8"),
  );
  const poly = level.arrows.filter((a) => a.points).length;
  const short = level.arrows.length - poly;
  const xs = level.arrows.map((a) => a.x);
  const ys = level.arrows.map((a) => a.y);
  console.log(
    `${file}: 折线=${poly} 短箭头=${short} x范围=${Math.min(...xs)}~${Math.max(...xs)} y范围=${Math.min(...ys)}~${Math.max(...ys)}`,
  );
  const sample = level.arrows[0];
  console.log(
    "  sample:",
    JSON.stringify({ id: sample.id, x: sample.x, y: sample.y, dir: sample.dir, len: sample.points ? sample.points.length : 0, layer: sample.layer }),
  );
}
