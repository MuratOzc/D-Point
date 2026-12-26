const BOARD = 'M8 0H202Q210 0 210 8V202Q210 210 202 210H122V262L105 300 88 262V210H8Q0 210 0 202V8Q0 0 8 0ZM46 28V182H80V28ZM92 28V60H107C125 60 132 68 132 88V122C132 142 125 150 107 150H92V182H113C151 182 168 162 168 124V86C168 48 151 28 113 28Z';

export const Logo = () => <svg className="logo" viewBox="0 0 900 300" role="img" aria-label="D Point"><path d={BOARD} className="wordboard" fillRule="evenodd" /><text x="256" y="210" className="wordmark">POINT</text></svg>;
