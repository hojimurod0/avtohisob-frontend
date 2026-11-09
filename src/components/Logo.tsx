// AvtoHisob logosi: qora "A" va ko'k "H" bir-biriga bog'langan monogramma.
const BOX = { x: 90, y: 52, w: 155, h: 90 };

function Mark() {
  return (
    <>
      <g fill="var(--logo-ink, #1B2030)">
        <path d="M95 137 116 137 154 72 141 72Z" />
        <path d="M141 72H176V77H146Z" />
        <path d="M157 72H176V129L171 137H158Z" />
        <path d="M135 120H177L175 125H131Z" />
      </g>
      <g fill="var(--logo-blue, #2F6BE6)">
        <path d="M173 88H229L222 106H166Z" />
        <path d="M167 106H183L179 119H163Z" />
        <path d="M219 56H240L214 129 198 137H193Z" />
      </g>
    </>
  );
}

/** Faqat "AH" monogrammasi (shaffof fonda). */
export function LogoMonogram({ height = 40 }: { height?: number }) {
  return (
    <svg height={height} width={(height * BOX.w) / BOX.h} viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`} className="logo-svg" aria-hidden>
      <Mark />
    </svg>
  );
}

/** To'liq logo: tepada "AH" monogrammasi, pastida "Avto" + "Hisob". */
export function LogoFull({ width = 220 }: { width?: number }) {
  const h = Math.round(width * 0.36);
  return (
    <span className="logo-lockup" style={{ fontSize: Math.round(width * 0.17) }} role="img" aria-label="AvtoHisob">
      <LogoMonogram height={h} />
      <span className="logo-words">
        Avto<b>Hisob</b>
      </span>
    </span>
  );
}

/** Kvadrat ikonka (brauzer tabi, telefon): oq fonda "AH". */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="logo-svg logo-mark-fixed" aria-hidden>
      <rect x="0.5" y="0.5" width="63" height="63" rx="16" fill="#FFFFFF" stroke="#E1E6ED" />
      <svg x="8" y="19" width="48" height="27.9" viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`}>
        <g fill="#1B2030">
          <path d="M95 137 116 137 154 72 141 72Z" />
          <path d="M141 72H176V77H146Z" />
          <path d="M157 72H176V129L171 137H158Z" />
          <path d="M135 120H177L175 125H131Z" />
        </g>
        <g fill="#2F6BE6">
          <path d="M173 88H229L222 106H166Z" />
          <path d="M167 106H183L179 119H163Z" />
          <path d="M219 56H240L214 129 198 137H193Z" />
        </g>
      </svg>
    </svg>
  );
}
