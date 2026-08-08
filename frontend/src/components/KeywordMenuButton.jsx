import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * The ⋯ menu on a Keywords header: Copy / Paste / Clear. Positioned via
 * `position: fixed` + coordinates computed from the button's own
 * getBoundingClientRect() rather than `position: absolute` — the Keywords
 * section lives inside a scrollable form body (`overflow-y-auto`), and an
 * absolutely-positioned dropdown gets silently clipped by that ancestor's
 * scroll box whenever the button sits anywhere near the bottom of the
 * currently-visible scrolled area (which is often, since Keywords is
 * mid-form) — from the contributor's side that reads as "clicking does
 * nothing". `fixed` positioning is relative to the viewport, so it escapes
 * that clipping entirely.
 */
export default function KeywordMenuButton({ keywordCount, onCopy, onPaste, onClear }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    // Only close for clicks genuinely outside the button+menu. A blanket
    // "any click closes it" (even gated on capture phase) removes the menu
    // from the DOM before a menu item's own bubble-phase onClick ever runs,
    // so Copy/Paste/Clear silently did nothing — the click never reached them.
    const closeIfOutside = (event) => {
      if (buttonRef.current?.contains(event.target)) return;
      if (menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const close = () => setOpen(false);
    document.addEventListener('click', closeIfOutside, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('click', closeIfOutside, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  // Positions below the button first; the layout effect below flips it above
  // when there isn't enough room, once the menu's real height is known.
  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const menuWidth = 176; // w-44
    const menuHeight = menuRef.current?.getBoundingClientRect().height ?? 0;
    let top = rect.bottom + 4;
    if (top + menuHeight > window.innerHeight) {
      top = Math.max(8, rect.top - menuHeight - 4);
    }
    setPosition({ top, left: Math.max(8, rect.right - menuWidth) });
  }, [open]);

  const toggle = (event) => {
    event.stopPropagation();
    setOpen((current) => !current);
  };

  const runAndClose = (action) => (event) => {
    event.stopPropagation();
    setOpen(false);
    action();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label="Keyword options"
        aria-expanded={open}
        title="Keyword options"
        className="text-slate-400 transition hover:text-slate-700"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
          <path d="M10 3a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM10 8.5a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM10 14a1.5 1.5 0 110 3 1.5 1.5 0 010-3z" />
        </svg>
      </button>
      {open && (
        <div
          ref={menuRef}
          style={{ position: 'fixed', top: position.top, left: position.left }}
          className="z-50 w-44 overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-slate-200"
        >
          <button
            type="button"
            onClick={runAndClose(onCopy)}
            disabled={keywordCount === 0}
            className="block w-full px-4 py-2.5 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Copy keywords
          </button>
          <button
            type="button"
            onClick={runAndClose(onPaste)}
            className="block w-full px-4 py-2.5 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Paste keywords
          </button>
          <button
            type="button"
            onClick={runAndClose(onClear)}
            disabled={keywordCount === 0}
            className="block w-full px-4 py-2.5 text-left text-sm font-medium text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Clear keywords
          </button>
        </div>
      )}
    </>
  );
}
