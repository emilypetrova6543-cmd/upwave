import { useActivity } from '@/context/ActivityContext';

export default function MembershipChartPoster() {
  const { data } = useActivity();

  return (
    <div className="relative w-full max-w-lg mx-auto rounded-2xl overflow-hidden shadow-2xl"
      style={{ background: 'radial-gradient(ellipse at 50% 20%, hsl(220 100% 22%), hsl(222 100% 8%) 75%)' }}>
      {/* Teal glow accents */}
      <div className="absolute -top-24 -left-16 w-72 h-72 rounded-full opacity-25 blur-3xl"
        style={{ background: 'hsl(168 100% 45%)' }} />
      <div className="absolute -bottom-24 -right-16 w-72 h-72 rounded-full opacity-20 blur-3xl"
        style={{ background: 'hsl(168 100% 45%)' }} />

      {/* Stars overlay */}
      <div className="absolute inset-0 opacity-30" style={{
        backgroundImage: 'radial-gradient(1px 1px at 15% 25%, white, transparent), radial-gradient(1px 1px at 45% 65%, white, transparent), radial-gradient(1px 1px at 75% 15%, white, transparent), radial-gradient(1px 1px at 85% 55%, white, transparent), radial-gradient(1px 1px at 25% 85%, white, transparent), radial-gradient(1px 1px at 55% 45%, white, transparent)',
      }} />

      <div className="relative z-10 p-6 pb-8 space-y-5">
        {/* Header */}
        <div className="text-center space-y-1">
          <p className="font-display font-black text-sm tracking-[0.2em] uppercase"
            style={{ color: 'hsl(168 100% 55%)' }}>Upwave</p>
          <h2 className="font-display font-black text-xl text-white tracking-tight uppercase"
            style={{ textShadow: '0 0 24px hsl(168 100% 45% / 0.5)' }}>
            Membership Level Chart
          </h2>
          <p className="text-xs" style={{ color: 'hsl(210 30% 70%)' }}>Benefits and requirements for each level</p>
        </div>

        {/* Table */}
        <div className="rounded-xl overflow-hidden backdrop-blur-sm"
          style={{
            border: '1px solid hsl(168 80% 40% / 0.35)',
            background: 'linear-gradient(180deg, hsl(222 80% 10% / 0.7), hsl(220 70% 14% / 0.5))',
          }}>
          {/* Table header */}
          <div className="grid grid-cols-4 gap-1 px-4 py-3"
            style={{
              borderBottom: '1px solid hsl(168 60% 35% / 0.4)',
              background: 'linear-gradient(90deg, hsl(222 100% 16%), hsl(168 80% 22%))',
            }}>
            <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'hsl(168 80% 80%)' }}>Level</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-center" style={{ color: 'hsl(168 80% 80%)' }}>Deposit</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-center" style={{ color: 'hsl(168 80% 80%)' }}>Tasks/Day</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-center" style={{ color: 'hsl(168 80% 80%)' }}>Commission</span>
          </div>

          {/* Table rows */}
          {data.membershipData.map((row, i) => (
            <div key={i} className="grid grid-cols-4 gap-1 px-4 py-3 transition-colors"
              style={{ borderBottom: i === data.membershipData.length - 1 ? 'none' : '1px solid hsl(168 40% 25% / 0.3)' }}>
              <span className="text-sm font-bold text-white">{row.level}</span>
              <span className="text-sm font-bold text-center" style={{ color: 'hsl(168 100% 60%)' }}>{row.deposit}</span>
              <span className="text-sm font-bold text-center" style={{ color: 'hsl(210 80% 80%)' }}>*{row.dailyTasks}*</span>
              <span className="text-sm font-bold text-center" style={{ color: 'hsl(168 70% 70%)' }}>{row.commission}</span>
            </div>
          ))}
        </div>

        {/* Terms */}
        <div className="space-y-2 pt-1">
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
            <p className="text-[10px] leading-relaxed flex items-start gap-1.5"
              style={{ color: 'hsl(210 25% 75%)' }}>
              <span style={{ color: 'hsl(168 100% 55%)' }} className="mt-px">•</span>
              <span>Do not hesitate to contact our online support for information.</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
