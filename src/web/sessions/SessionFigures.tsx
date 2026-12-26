import { useId } from 'react';
import type { ContextOccupancy, CostTotal, SessionUsage, TokenTotals } from './live-session-store';
import { costText, INCOMPLETE_COST_TEXT, percentOf, shortTokens, usageLevelOf } from './usage-format';

function ContextFigure({ context }: { context: ContextOccupancy }) {
  const percent = percentOf(context);
  const level = usageLevelOf(percent);
  const filled = Math.min(100, Math.max(0, percent));
  return (
    <span className="session-figure session-figure-context" title={`Context: ${shortTokens(context.used)} / ${shortTokens(context.window)}`}>
      <span className="session-figure-bar" aria-hidden="true">
        <span className={`session-figure-bar-fill usage-${level}`} style={{ width: `${filled}%` }} />
      </span>
      <span>
        <span className="visually-hidden">Context </span>
        <b className={`usage-${level}`}>{`${percent}%`}</b>
        <span className="session-figure-window">{` of ${shortTokens(context.window)}`}</span>
      </span>
    </span>
  );
}

/** The context of the phone header. */
export function ContextPill({ context }: { context: ContextOccupancy }) {
  const percent = percentOf(context);
  return (
    <span className={`session-header-context usage-${usageLevelOf(percent)}`}>
      <span className="visually-hidden">Context </span>
      {`${percent}%`}
    </span>
  );
}

const TOKEN_PARTS: [label: string, part: keyof TokenTotals][] = [
  ['Input', 'input'],
  ['Output', 'output'],
  ['Cache write', 'cacheWrite'],
  ['Cache read', 'cacheRead'],
];

const totalOf = (tokens: TokenTotals) => tokens.input + tokens.output + tokens.cacheWrite + tokens.cacheRead;

function TokensFigure({ tokens }: { tokens: TokenTotals }) {
  const tooltipId = useId();
  return (
    <span className="session-figure session-figure-tokens" tabIndex={0} aria-describedby={tooltipId}>
      {`${shortTokens(totalOf(tokens))} tokens`}
      <span className="session-figure-tokens-tooltip vx-popup-glass" id={tooltipId} role="tooltip">
        {TOKEN_PARTS.map(([label, part]) => (
          <span className="session-figure-tokens-part" key={part}>
            <span className="session-figure-label">{label}</span>
            <span>{shortTokens(tokens[part])}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

function CostAmount({ cost }: { cost: CostTotal }) {
  return (
    <>
      <span title="Estimated cost at API list prices">{costText(cost.usd)}</span>
      {cost.incomplete && (
        <span className="usage-incomplete" role="img" aria-label={INCOMPLETE_COST_TEXT} title={INCOMPLETE_COST_TEXT}>
          incomplete
        </span>
      )}
    </>
  );
}

/** The value of the row "Tokens and cost" of the phone menu. */
export function TokensAndCost({ usage }: { usage?: SessionUsage | undefined }) {
  return (
    <span className="session-menu-figures">
      {usage?.tokens && <span>{shortTokens(totalOf(usage.tokens))}</span>}
      {usage?.tokens && usage.cost && <span aria-hidden="true">·</span>}
      {usage?.cost && <CostAmount cost={usage.cost} />}
    </span>
  );
}

export function SessionFigures({ usage }: { usage?: SessionUsage }) {
  if (!usage) return null;
  return (
    <span className="session-figures">
      {usage.context && <ContextFigure context={usage.context} />}
      {usage.tokens && <TokensFigure tokens={usage.tokens} />}
      {usage.cost && (
        <span className="session-figure session-figure-cost">
          <CostAmount cost={usage.cost} />
        </span>
      )}
    </span>
  );
}
