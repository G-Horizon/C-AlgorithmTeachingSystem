import type {
  GraphState,
  GridState,
  InteractionSpec,
  IntervalState,
  NumberArrayState,
  RecursionState,
  SequenceState,
  TableState,
} from "./interactionSpec";
import PixiGraphInteractiveTemplate from "./PixiGraphInteractiveTemplate";
import PixiGridInteractiveTemplate from "./PixiGridInteractiveTemplate";
import PixiIntervalInteractiveTemplate from "./PixiIntervalInteractiveTemplate";
import PixiNumberArrayInteractiveTemplate from "./PixiNumberArrayInteractiveTemplate";
import PixiRecursionInteractiveTemplate from "./PixiRecursionInteractiveTemplate";
import PixiSequenceInteractiveTemplate from "./PixiSequenceInteractiveTemplate";
import PixiTableInteractiveTemplate from "./PixiTableInteractiveTemplate";

export type SpecRendererProps = {
  spec: InteractionSpec;
  regenerateSpec?: (values: readonly number[]) => InteractionSpec<SequenceState>;
  onComplete?: () => void;
  codeDefaultOpen?: boolean;
};

/**
 * 通用渲染开关：按 spec.renderer 把任意合法 InteractionSpec 交给对应 PixiJS 模板。
 * 这是"选模 → 渲染"的运行时链接，Skill 产出的 spec 可用它直接预览。
 */
export default function SpecRenderer({ spec, regenerateSpec, onComplete, codeDefaultOpen }: SpecRendererProps) {
  switch (spec.renderer) {
    case "sequence":
      return (
        <PixiSequenceInteractiveTemplate
          spec={spec as InteractionSpec<SequenceState>}
          regenerateSpec={regenerateSpec}
          onComplete={onComplete}
          codeDefaultOpen={codeDefaultOpen}
        />
      );
    case "graph":
      return (
        <PixiGraphInteractiveTemplate
          spec={spec as InteractionSpec<GraphState>}
          onComplete={onComplete}
          codeDefaultOpen={codeDefaultOpen}
        />
      );
    case "table":
      return (
        <PixiTableInteractiveTemplate
          spec={spec as InteractionSpec<TableState>}
          onComplete={onComplete}
          codeDefaultOpen={codeDefaultOpen}
        />
      );
    case "recursion":
      return (
        <PixiRecursionInteractiveTemplate
          spec={spec as InteractionSpec<RecursionState>}
          onComplete={onComplete}
          codeDefaultOpen={codeDefaultOpen}
        />
      );
    case "grid":
      return (
        <PixiGridInteractiveTemplate
          spec={spec as InteractionSpec<GridState>}
          onComplete={onComplete}
          codeDefaultOpen={codeDefaultOpen}
        />
      );
    case "numberArray":
      return (
        <PixiNumberArrayInteractiveTemplate
          spec={spec as InteractionSpec<NumberArrayState>}
          onComplete={onComplete}
          codeDefaultOpen={codeDefaultOpen}
        />
      );
    case "interval":
      return (
        <PixiIntervalInteractiveTemplate
          spec={spec as InteractionSpec<IntervalState>}
          onComplete={onComplete}
          codeDefaultOpen={codeDefaultOpen}
        />
      );
    default:
      return <p className="spec-renderer-missing">不支持的 renderer：{String(spec.renderer)}。</p>;
  }
}
