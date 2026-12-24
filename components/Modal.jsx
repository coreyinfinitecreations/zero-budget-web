'use client';

import { useEffect } from 'react';

export default function Modal({ title, onClose, children, className = '' }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="zb-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`zb-modal ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="zb-modal-head">
          <h2>{title}</h2>
          <button type="button" className="zb-x" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Confirm({ title, message, confirmLabel, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose} className="small">
      <div className="zb-modal-body">
        <p>{message}</p>
      </div>
      <div className="zb-modal-foot">
        <span />
        <button type="button" className="zb-link" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="zb-btn danger"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
