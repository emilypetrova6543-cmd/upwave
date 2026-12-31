import { useActivity } from '@/context/ActivityContext';

export default function CheckInPoster() {
  const { data } = useActivity();

  return (
    <div className="relative w-full max-w-lg mx-auto rounded-2xl overflow-hidden shadow-2xl"
      style={{ background: 'radial-gradient(ellipse at 50% 20%, hsl(220 100% 22%), hsl(222 100% 8%) 75%)' }}>
      {/* Teal glow accent */}
      <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full opacity-30 blur-3xl"
        style={{ background: 'hsl(168 100% 45%)' }} />
      <div className="absolute -bottom-20 -left-20 w-64 h-64 rounded-full opacity-20 blur-3xl"
        style={{ background: 'hsl(168 100% 45%)' }} />

      {/* Stars overlay */}
      <div className="absolute inset-0 opacity-30" style={{
        backgroundImage: 'radial-gradient(1px 1px at 20% 30%, white, transparent), radial-gradient(1px 1px at 40% 70%, white, transparent), radial-gradient(1px 1px at 60% 20%, white, transparent), radial-gradient(1px 1px at 80% 50%, white, transparent), radial-gradient(1px 1px at 10% 80%, white, transparent), radial-gradient(1px 1px at 70% 90%, white, transparent), radial-gradient(1px 1px at 50% 50%, white, transparent), radial-gradient(1px 1px at 90% 15%, white, transparent)',
      }} />

      <div className="relative z-10 p-6 pb-8 space-y-5">
        {/* Header */}
        <div className="text-center space-y-1">
          <p className="font-display font-black text-sm tracking-[0.2em] uppercase"
            style={{ color: 'hsl(168 100% 55%)' }}>Upwave</p>
          <h2 className="font-display font-black text-2xl text-white tracking-tight"
            style={{ textShadow: '0 0 24px hsl(168 100% 45% / 0.5)' }}>
            Check In Program
          </h2>
        </div>

        {/* Milestones */}
        <div className="space-y-3">
          {data.checkInProgram.map((m, i) => (
            <div key={i} className="flex items-center gap-3 rounded-xl p-3 backdrop-blur-sm"
              style={{
                border: '1px solid hsl(168 80% 40% / 0.35)',
                background: 'linear-gradient(90deg, hsl(222 80% 12% / 0.7), hsl(220 70% 18% / 0.55))',
              }}>
              <div className="h-12 w-12 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'linear-gradient(135deg, hsl(222 100% 18%), hsl(168 100% 40%))', boxShadow: '0 0 16px hsl(168 100% 45% / 0.4)' }}>
                <span className="font-display font-black text-lg text-white">{String(m.day).padStart(2, '0')}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium" style={{ color: 'hsl(168 40% 70%)' }}>Check-in</p>
                <p className="text-sm text-white font-bold">Day {m.day}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-display font-black text-xl"
                  style={{ color: 'hsl(168 100% 60%)', textShadow: '0 0 12px hsl(168 100% 45% / 0.6)' }}>
                  {m.reward}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Terms */}
        <div className="space-y-2 pt-2">
          <p className="text-center font-display font-bold text-xs tracking-wider uppercase"
            style={{ color: 'hsl(168 60% 65%)' }}>Terms & Conditions</p>
          <div className="space-y-1.5">
            {data.checkInTerms.split('.').filter(s => s.trim()).map((line, i) => (
              <p key={i} className="text-[10px] leading-relaxed flex items-start gap-1.5"
                style={{ color: 'hsl(210 25% 75%)' }}>
                <span style={{ color: 'hsl(168 100% 55%)' }} className="mt-px">•</span>
                <span>{line.trim()}.</span>
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
