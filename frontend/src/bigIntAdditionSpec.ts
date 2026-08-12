import type { InteractionSpec, InteractionStep, NumberArrayState, NumberDigit } from "./interactionSpec";

const CODE = [
  "#include <iostream>",
  "#include <vector>",
  "using namespace std;",
  "",
  "int main() {",
  "    string a, b;",
  "    cin >> a >> b;",
  "    vector<int> A(a.size()), B(b.size());",
  "    for (int i = 0; i < a.size(); i++) A[i] = a[a.size()-1-i] - '0';",
  "    for (int i = 0; i < b.size(); i++) B[i] = b[b.size()-1-i] - '0';",
  "    int len = max(A.size(), B.size());",
  "    vector<int> C(len + 1, 0);",
  "    int carry = 0;",
  "    for (int i = 0; i < len; i++) {",
  "        int sum = (i < A.size() ? A[i] : 0) + (i < B.size() ? B[i] : 0) + carry;",
  "        C[i] = sum % 10;",
  "        carry = sum / 10;",
  "    }",
  "    C[len] = carry;",
  "    while (C.size() > 1 && C.back() == 0) C.pop_back();",
  "    for (int i = C.size()-1; i >= 0; i--) cout << C[i];",
  "    return 0;",
  "}",
].join("\n");

const L_REV = 9;
const L_LOOP = 14;
const L_SUM = 15;
const L_WRITE = 16;
const L_CARRY = 17;
const L_TOP = 19;
const L_DONE = 21;

const PLACE_LABELS = ["个", "十", "百", "千", "万", "十万"];

/** 大数加法演示:数字字符串(十进制),逐位相加,显示进位。 */
export function createBigIntAdditionSpec(aStr = "1234", bStr = "9876"): InteractionSpec<NumberArrayState> {
  const aDigits = aStr.split("").map((ch) => Number(ch)).reverse();
  const bDigits = bStr.split("").map((ch) => Number(ch)).reverse();
  const len = Math.max(aDigits.length, bDigits.length);

  // 高位在左(索引 0 最高位),低位在右。计算从右往左。
  const places: Array<{ place: number; a?: number; b?: number }> = [];
  for (let col = 0; col < len; col += 1) {
    const placeIndex = col; // 0=个位
    places.push({
      place: placeIndex,
      a: aDigits[placeIndex],
      b: bDigits[placeIndex],
    });
  }
  // 显示顺序:高位在左
  const displayCols = places.slice().reverse();

  const resultDigits = new Array<number | undefined>(len + 1).fill(undefined);
  const carryAt = new Array<number>(len).fill(0);
  let currentCarry = 0;

  const buildRows = (
    activeCol: number | undefined,
    activePlace: number | undefined,
  ): NumberDigit[][] => {
    const rowA: NumberDigit[] = [];
    const rowB: NumberDigit[] = [];
    const rowC: NumberDigit[] = [];
    displayCols.forEach(({ place }, index) => {
      const a = aDigits[place];
      const b = bDigits[place];
      const result = resultDigits[place];
      const isActive = activeCol === index;
      rowA.push({
        id: `a${place}`,
        place,
        label: PLACE_LABELS[place],
        value: a !== undefined ? String(a) : "",
        status: isActive ? "active" : "done",
      });
      rowB.push({
        id: `b${place}`,
        place,
        label: PLACE_LABELS[place],
        value: b !== undefined ? String(b) : "",
        status: isActive ? "active" : "done",
      });
      const carryNow = carryAt[place];
      rowC.push({
        id: `c${place}`,
        place,
        label: PLACE_LABELS[place],
        value: result !== undefined ? String(result) : "",
        status:
          result === undefined
            ? activePlace === place
              ? "active"
              : "pending"
            : "result",
        ...(carryNow ? { carry: String(carryNow) } : {}),
      });
    });
    // 最高进位列(单独一列在左)
    const topResult = resultDigits[len];
    rowC.push({
      id: `c${len}`,
      place: len,
      label: PLACE_LABELS[len] ?? "万+",
      value: topResult !== undefined ? String(topResult) : "",
      status: topResult === undefined ? (activePlace === len ? "active" : "pending") : "result",
    });
    return [rowA, rowB, rowC];
  };

  const snapshot = (
    activeCol: number | undefined,
    activePlace: number | undefined,
    meta: Record<string, string | number>,
  ): NumberArrayState => ({
    rows: buildRows(activeCol, activePlace),
    rowLabels: ["加数 A", "加数 B", "结果 C"],
    activeDigits: activePlace !== undefined ? [`a${activePlace}`, `b${activePlace}`, `c${activePlace}`] : [],
    meta,
  });

  const steps: InteractionStep<NumberArrayState>[] = [];

  steps.push({
    id: "bigint-ready",
    kind: "ready",
    state: snapshot(undefined, undefined, { "算式": `${aStr} + ${bStr}` }),
    activeTargets: [],
    message: "先按位倒序存好两个数。",
    codeLine: L_REV,
  });

  for (let col = 0; col < len; col += 1) {
    const place = col;
    const a = aDigits[place] ?? 0;
    const b = bDigits[place] ?? 0;
    const sum = a + b + currentCarry;
    const result = sum % 10;
    const nextCarry = Math.floor(sum / 10);
    const placeName = PLACE_LABELS[place];

    const displayIndex = len - 1 - col; // 从右往左 = 显示索引从右
    steps.push({
      id: `bigint-sum-${place}`,
      kind: "sum",
      state: snapshot(displayIndex, place, { "计算": `${a}+${b}${currentCarry ? `+进位${currentCarry}` : ""}`, "结果位": result }),
      activeTargets: [`a${place}`],
      message: `${placeName}位：${a} + ${b}${currentCarry ? ` + 进位${currentCarry}` : ""}。`,
      codeLine: L_SUM,
      expectedAction: { type: "select", target: `a${place}` },
    });

    resultDigits[place] = result;
    carryAt[place] = currentCarry;
    currentCarry = nextCarry;
    steps.push({
      id: `bigint-write-${place}`,
      kind: "write",
      state: snapshot(displayIndex, place, { "写结果": result, "进位": nextCarry }),
      activeTargets: [],
      message: `结果位写 ${result}${nextCarry ? `，进位 ${nextCarry}` : "，无进位"}。`,
      codeLine: nextCarry ? L_CARRY : L_WRITE,
    });
  }

  resultDigits[len] = currentCarry;
  steps.push({
    id: "bigint-top",
    kind: "write",
    state: snapshot(undefined, len, { "最高位": currentCarry || "无" }),
    activeTargets: [],
    message: currentCarry ? `最高位再写进位 ${currentCarry}。` : "最高位无进位。",
    codeLine: L_TOP,
  });

  steps.push({
    id: "bigint-complete",
    kind: "complete",
    state: snapshot(undefined, undefined, { "答案": `${aStr}+${bStr}` }),
    activeTargets: [],
    message: "完成！结果从高位到低位读出来。",
    codeLine: L_DONE,
  });

  return {
    id: "bigint-addition",
    title: "大数加法 · 位数组交互模板",
    renderer: "numberArray",
    initialState: snapshot(undefined, undefined, { "算式": `${aStr} + ${bStr}` }),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
