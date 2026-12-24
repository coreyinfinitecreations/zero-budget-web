import Link from 'next/link';
import { formatMoneyCents } from '../../lib/budget';

// Goals at the top of the budget, focus goal first.
export default function GoalsCard({ goals, focusGoalId, onFocusGoal }) {
  if (!goals?.length) return null;
  const focus = goals.find((g) => g.id === focusGoalId);
  const listed = focus ? [focus, ...goals.filter((g) => g !== focus)] : goals;
  return (
    <section className="zb-group">
      <header className="zb-group-head zb-goals-head">
        <div className="zb-group-name"><span>Goals</span></div>
        <Link href="/goals" className="zb-link">Manage</Link>
      </header>
      <div className="zb-goals">
        {listed.map((g) => {
          const saved = Number(g.saved) || 0;
          const target = Number(g.target) || 0;
          return (
            <div key={g.id} className={`zb-goal${g === focus ? ' focus' : ''}`}>
              <div className="zb-goal-line">
                <b>{g.name}</b>
                {g === focus ? (
                  <em>Focus goal</em>
                ) : (
                  <button type="button" className="zb-link" onClick={() => onFocusGoal(g.id)}>Make focus</button>
                )}
              </div>
              <div className="zb-bar"><i style={{ width: `${target > 0 ? Math.min(100, (saved / target) * 100) : 0}%` }} /></div>
              <small>{formatMoneyCents(saved)} saved of {formatMoneyCents(target)}{g.linkedName ? ` · ${g.linkedName}` : ''}</small>
            </div>
          );
        })}
      </div>
    </section>
  );
}
