'use client';

import { useEffect, useRef, useState } from 'react';
import { formatMoneyCents } from '../../lib/budget';
import { canDrop, txKey } from '../../lib/ledger';

const HOLD = 220; // press-and-hold before a touch becomes a drag
const EDGE = 90; // dragging this close to the top or the tray scrolls the page

// Phone layout: new transactions as bubbles along the bottom, dragged onto a budget line.
export default function TransactionTray({ txns, categories, suggest, onOpen, onAssign, onDelete, onClose }) {
  const [drag, setDrag] = useState(null); // { tx, x, y, zone }
  const tray = useRef(null);
  const live = useRef(null); // the gesture in progress
  const swallowClick = useRef(false);
  const latest = useRef({});
  latest.current = { categories, onAssign, onDelete };

  const targetAt = (x, y, tx) => {
    const el = document.elementFromPoint(x, y)?.closest('[data-drop]');
    if (!el) return null;
    const id = el.getAttribute('data-drop');
    if (id === 'cancel' || id === 'delete') return { el, id };
    const [catId, itemId] = id.split(':');
    const cat = latest.current.categories.find((c) => String(c.id) === catId);
    const item = cat?.items.find((i) => String(i.id) === itemId);
    return item && canDrop(tx, cat) ? { el, id, cat, item } : null;
  };

  const hover = () => {
    const g = live.current;
    const hit = targetAt(g.x, g.y, g.tx);
    if (g.el !== hit?.el) {
      g.el?.removeAttribute('data-over');
      hit?.el.setAttribute('data-over', '');
      g.el = hit?.el;
    }
    setDrag({ tx: g.tx, x: g.x, y: g.y, zone: hit?.id });
  };

  const finish = (drop) => {
    const g = live.current;
    if (!g) return;
    live.current = null;
    clearTimeout(g.timer);
    clearInterval(g.scroller);
    g.cleanup();
    g.el?.removeAttribute('data-over');
    if (!g.dragging) return;
    swallowClick.current = true;
    setTimeout(() => (swallowClick.current = false), 50);
    const hit = drop && targetAt(g.x, g.y, g.tx);
    setDrag(null);
    if (hit?.id === 'delete') latest.current.onDelete(g.tx);
    else if (hit?.item) latest.current.onAssign(g.tx, hit.cat.id, hit.item.id);
  };

  const begin = () => {
    const g = live.current;
    if (!g || g.dragging) return;
    g.dragging = true;
    clearTimeout(g.timer);
    hover();
    g.scroller = setInterval(() => {
      const bottom = tray.current?.getBoundingClientRect().top ?? window.innerHeight;
      const top = document.querySelector('.zp-header')?.getBoundingClientRect().bottom ?? 0;
      // Only scroll down once the finger has been clear of the tray, so lifting a bubble doesn't move the page.
      if (g.y < bottom - EDGE) g.clear = true;
      const step = g.y < top + EDGE / 2 ? -14 : g.clear && g.y > bottom - EDGE && g.y < bottom ? 14 : 0;
      if (!step) return;
      window.scrollBy(0, step);
      hover();
    }, 30);
  };

  const down = (e, tx) => {
    if (e.button > 0 || live.current) return;
    const touch = e.pointerType !== 'mouse';
    const g = { tx, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, dragging: false };
    const move = (ev) => {
      g.x = ev.clientX;
      g.y = ev.clientY;
      if (g.dragging) return hover();
      const far = Math.hypot(g.x - g.startX, g.y - g.startY) > 8;
      if (far && touch) finish(false); // a swipe: let the row scroll
      else if (far) begin();
      return null;
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    g.cleanup = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
    if (touch) g.timer = setTimeout(begin, HOLD);
    live.current = g;
  };

  // Stop the page scrolling under a drag. Must be registered before the touch starts.
  useEffect(() => {
    const block = (e) => live.current?.dragging && e.preventDefault();
    window.addEventListener('touchmove', block, { passive: false });
    return () => {
      window.removeEventListener('touchmove', block);
      finish(false);
    };
  }, []);

  return (
    <>
      <div className="zb-tray-space" />
      <div className="zb-tray" ref={tray}>
        <div className="zb-tray-top">
          {drag ? (
            <>
              <div className={`zb-zone${drag.zone === 'cancel' ? ' on' : ''}`} data-drop="cancel">Cancel</div>
              <div className={`zb-zone danger${drag.zone === 'delete' ? ' on' : ''}`} data-drop="delete">Delete</div>
            </>
          ) : (
            <>
              <button type="button" className="zb-tray-x" onClick={onClose} aria-label="Close transactions">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </>
          )}
        </div>
        <div className="zb-bubbles">
          {txns.length === 0 && <div className="zb-bubble-empty">You’re all caught up</div>}
          {txns.map((tx) => {
            const hint = suggest(tx);
            const income = tx.type === 'income';
            return (
              <div className="zb-bubble-wrap" key={txKey(tx)}>
                <button
                  type="button"
                  className={`zb-bubble${income ? ' income' : ''}${drag && txKey(drag.tx) === txKey(tx) ? ' lifted' : ''}`}
                  onPointerDown={(e) => down(e, tx)}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={() => !swallowClick.current && onOpen(tx)}
                >
                  <small>{new Date(tx.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</small>
                  <b>{income ? '+' : '-'}{formatMoneyCents(tx.amount)}</b>
                  <span>{tx.vendor}</span>
                </button>
                {hint && (
                  <button type="button" className="zb-bubble-hint" onClick={() => onAssign(tx, hint.categoryId, hint.itemId)}>
                    ✓ {hint.name}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {drag && (
        <div className={`zb-bubble ghost${drag.tx.type === 'income' ? ' income' : ''}`} style={{ left: drag.x, top: drag.y }}>
          <b>{formatMoneyCents(drag.tx.amount)}</b>
          <span>{drag.tx.vendor}</span>
        </div>
      )}
    </>
  );
}
