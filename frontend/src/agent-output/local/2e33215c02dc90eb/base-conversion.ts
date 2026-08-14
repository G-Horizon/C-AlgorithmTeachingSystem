import type { InteractionSpec, InteractionStep, NumberArrayState, NumberDigit } from "../../../interactionSpec";

const CODE = [
  "int n = 29;  // 要转换的数",
  "while (n > 0) {",
  "    cout << n % 2;  // 记下余数",
  "    n = n / 2;      // 商继续除",
  "}",
  "// 余数倒读 = 11101",
  "// 4位一组: 0001 1101",
  "// 十六进制 = 1D",
].join("\n");

const L_INIT = 1;
const L_REM = 3;
const L_DIV = 4;
const L_READ = 6;
const L_GROUP = 7;
const L_HEX = 8;

function divDigits(
  values: readonly number[],
  filled: number,
  activeIndex: number | undefined,
  prefix: string,
): NumberDigit[] {
  return values.map((value, index) => ({
    id: `${prefix}${index}`,
    place: index,
    value: index < filled || activeIndex === index ? String(value) : undefined,
    status: activeIndex === index ? "active" : index < filled ? "result" : "pending",
  }));
}

function groupDigits(
  values: readonly string[],
  filled: number,
  activeIndex: number | undefined,
  prefix: string,
): NumberDigit[] {
  return values.map((value, index) => ({
    id: `${prefix}${index}`,
    place: index,
    value: index < filled || activeIndex === index ? value : undefined,
    status: activeIndex === index ? "active" : index < filled ? "result" : "pending",
  }));
}

export function createBaseConversionSpec(n: number = 29): InteractionSpec<NumberArrayState> {
  const divs: number[] = [];
  const quots: number[] = [];
  const rems: number[] = [];
  let cur = n;
  while (cur > 0) {
    divs.push(cur);
    quots.push(Math.floor(cur / 2));
    rems.push(cur % 2);
    cur = Math.floor(cur / 2);
  }
  const bits = rems.slice().reverse();

  const groups: string[] = [];
  const hexs: string[] = [];
  for (let i = bits.length - 1; i >= 0; i -= 4) {
    const start = Math.max(0, i - 3);
    const chunk = bits.slice(start, i + 1).join("");
    const padded = chunk.padStart(4, "0");
    groups.unshift(padded);
    hexs.unshift(parseInt(padded, 2).toString(16).toUpperCase());
  }

  const steps: InteractionStep<NumberArrayState>[] = [];

  const divState = (
    qFilled: number,
    rFilled: number,
    dFilled: number,
    ansFilled: boolean,
    activeId: string | undefined,
  ): NumberArrayState => {
    const isActive = (prefix: string, index: number) => activeId === `${prefix}${index}`;
    const dCells: NumberDigit[] = divs.map((v, i) => ({
      id: `d${i}`,
      place: i,
      value: i < dFilled || isActive("d", i) ? String(v) : undefined,
      status: isActive("d", i) ? "active" : i < dFilled ? "result" : "pending",
    }));
    const qCells: NumberDigit[] = quots.map((v, i) => ({
      id: `q${i}`,
      place: i,
      value: i < qFilled || isActive("q", i) ? String(v) : undefined,
      status: isActive("q", i) ? "active" : i < qFilled ? "result" : "pending",
    }));
    const rCells: NumberDigit[] = rems.map((v, i) => ({
      id: `r${i}`,
      place: i,
      value: i < rFilled || isActive("r", i) ? String(v) : undefined,
      status: isActive("r", i) ? "active" : i < rFilled ? "result" : "pending",
    }));
    const aCells: NumberDigit[] = bits.map((v, i) => ({
      id: `a${i}`,
      place: i,
      value: ansFilled ? String(v) : undefined,
      status: ansFilled ? "result" : "pending",
    }));
    return {
      rows: [dCells, qCells, rCells, aCells],
      rowLabels: ["被除数", "商", "余数", "答案"],
      activeDigits: activeId ? [activeId] : [],
      meta: { "算式": `${n}(10) → ?(2)` },
    };
  };

  const groupState = (
    gFilled: number,
    hFilled: number,
    activeId: string | undefined,
  ): NumberArrayState => {
    const bCells: NumberDigit[] = bits.map((v, i) => ({
      id: `b${i}`,
      place: i,
      value: String(v),
      status: "result",
    }));
    const gCells = groupDigits(groups, gFilled, activeId?.startsWith("g") ? Number(activeId.slice(1)) : undefined, "g");
    const hCells = groupDigits(hexs, hFilled, activeId?.startsWith("h") ? Number(activeId.slice(1)) : undefined, "h");
    return {
      rows: [bCells, gCells, hCells],
      rowLabels: ["二进制", "四位一组", "十六进制"],
      activeDigits: activeId ? [activeId] : [],
      meta: { "算式": `${bits.join("")}(2) → ?(16)` },
    };
  };

  steps.push({
    id: "base-ready",
    kind: "ready",
    state: divState(0, 0, 1, false, undefined),
    activeTargets: [],
    message: `把 ${n} 反复除以 2，记下余数。`,
    codeLine: L_INIT,
  });

  for (let i = 0; i < divs.length; i += 1) {
    const d = divs[i];
    steps.push({
      id: `base-qact-${i}`,
      kind: "write",
      state: divState(i, i, i + 1, false, `q${i}`),
      activeTargets: [`q${i}`],
      message: `${d}÷2，商是几？点一下。`,
      codeLine: L_DIV,
      expectedAction: { type: "select", target: `q${i}` },
    });
    steps.push({
      id: `base-qshow-${i}`,
      kind: "write",
      state: divState(i + 1, i, i + 2, false, undefined),
      activeTargets: [],
      message: quots[i] === 0 ? "商是 0，除完啦。" : `商是 ${quots[i]}，继续除。`,
      codeLine: L_DIV,
    });
    steps.push({
      id: `base-ract-${i}`,
      kind: "write",
      state: divState(i + 1, i, i + 2, false, `r${i}`),
      activeTargets: [`r${i}`],
      message: `${d}÷2，余数是几？点一下。`,
      codeLine: L_REM,
      expectedAction: { type: "select", target: `r${i}` },
    });
    steps.push({
      id: `base-rshow-${i}`,
      kind: "write",
      state: divState(i + 1, i + 1, i + 2, false, undefined),
      activeTargets: [],
      message: `余数是 ${rems[i]}，记下了。`,
      codeLine: L_REM,
    });
  }

  steps.push({
    id: "base-ans-act",
    kind: "write",
    state: divState(divs.length, divs.length, divs.length, false, `a0`),
    activeTargets: [`a0`],
    message: "余数倒读，就是答案。",
    codeLine: L_READ,
    expectedAction: { type: "select", target: `a0` },
  });
  steps.push({
    id: "base-ans-show",
    kind: "write",
    state: divState(divs.length, divs.length, divs.length, true, undefined),
    activeTargets: [],
    message: `答案 ${bits.join("")}，再换十六进制。`,
    codeLine: L_READ,
  });

  steps.push({
    id: "base-gact",
    kind: "write",
    state: groupState(0, 0, "g0"),
    activeTargets: ["g0"],
    message: "从右 4 位一组分出来。",
    codeLine: L_GROUP,
    expectedAction: { type: "select", target: "g0" },
  });
  steps.push({
    id: "base-gshow",
    kind: "write",
    state: groupState(2, 0, undefined),
    activeTargets: [],
    message: `分成 ${groups.join(" 和 ")}。`,
    codeLine: L_GROUP,
  });
  steps.push({
    id: "base-h0act",
    kind: "write",
    state: groupState(2, 0, "h0"),
    activeTargets: ["h0"],
    message: `左组 ${groups[0]} 换十六进制。`,
    codeLine: L_HEX,
    expectedAction: { type: "select", target: "h0" },
  });
  steps.push({
    id: "base-h0show",
    kind: "write",
    state: groupState(2, 1, undefined),
    activeTargets: [],
    message: `${groups[0]} 就是十六进制的 ${hexs[0]}。`,
    codeLine: L_HEX,
  });
  steps.push({
    id: "base-h1act",
    kind: "write",
    state: groupState(2, 1, "h1"),
    activeTargets: ["h1"],
    message: `右组 ${groups[1]} 换十六进制。`,
    codeLine: L_HEX,
    expectedAction: { type: "select", target: "h1" },
  });
  steps.push({
    id: "base-h1show",
    kind: "write",
    state: groupState(2, 2, undefined),
    activeTargets: [],
    message: `${groups[1]} 就是十六进制的 ${hexs[1]}。`,
    codeLine: L_HEX,
  });

  steps.push({
    id: "base-complete",
    kind: "complete",
    state: groupState(2, 2, undefined),
    activeTargets: [],
    message: `完成！${n} 得 ${bits.join("")} 和 ${hexs.join("")}。`,
    codeLine: L_HEX,
  });

  return {
    id: "base-conversion",
    title: "进制转换 · 短除法",
    renderer: "numberArray",
    initialState: divState(0, 0, 1, false, undefined),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
