import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Heart, Zap, Brain, Target, Users, Search, Monitor, Megaphone, Palette, ShoppingCart, Star, ArrowUpRight, MapPin, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import FloatingSupport from '@/components/FloatingSupport';
import SupportModal from '@/components/SupportModal';
import logo from '@/assets/logo.png';
import footerLogo from '@/assets/footer-logo.png';
import about1 from '@/assets/about/about-1.png';
import about2 from '@/assets/about/about-2.png';
import about3 from '@/assets/about/about-3.png';
import about4 from '@/assets/about/about-4.png';
import about5 from '@/assets/about/about-5.png';
import about6 from '@/assets/about/about-6.png';

const ABOUT_PHOTOS = [
  { src: about1, alt: 'The Upwave Team — hero' },
  { src: about2, alt: 'Our Values' },
  { src: about3, alt: 'This is Upwave — team photos' },
  { src: about4, alt: 'Our Investors' },
  { src: about5, alt: 'Bring Science to Top-of-Funnel' },
  { src: about6, alt: 'Upwave footer' },
];

const VALUES = [
  {
    icon: Heart,
    title: 'Unusually Caring',
    description: "Celebrates others' milestones, values others' identity, goes out of the way to know colleagues, respectful of others' time and perspective and gives others the benefit of the doubt.",
  },
  {
    icon: Zap,
    title: 'Bias Toward Action',
    description: "Believes done is better than perfect, when sees a problem, addresses it without being asked to, honors commitments: does what they say they'll do, doesn't let discussion of a problem outlast time to solve it, and no task is beneath them.",
  },
  {
    icon: Brain,
    title: 'Intellectual, not just Intelligent',
    description: 'Asks "why" often, curious about our industry and aspects of Upwave outside of their role, proudly wonkish, crisp and precise in communication, logical, structured approach to problem-solving.',
  },
  {
    icon: Target,
    title: 'Upwave Matters',
    description: 'Puts company goals ahead of their ego, respects how their piece fits into the whole puzzle, helps with tasks outside of their role, contributes to team bonding and the Upwave community, proud when Upwave wins, and fights harder when we lose.',
  },
  {
    icon: Users,
    title: 'Play Nice with Others',
    description: 'Gracious in disagreement, debates to learn, not win, takes their work seriously, but not themselves, energized by collaboration, and high EQ: aware of their impact on others.',
  },
];

const LEADERSHIP = [
  {
    key: 'chris-kelly',
    name: 'Chris Kelly',
    role: 'CEO — Chief Executive Officer',
    bio: 'Chris is a serial tech entrepreneur with experience in enterprise software, big data, brand marketing, financial services, and management consulting. He founded multiple web startups, including an online college textbook market and DeliveryEdge, a same-day delivery service for consumer goods startup. Earlier in his career, Chris worked in Marketing and Business Development for SavvyMoney, was a Management Consultant at McKinsey & Co. and an Investor at Matrix Partners.',
    extra: 'Chris is an accomplished Founder, Entrepreneur, and Venture Capitalist. He holds a degree in finance and economics from the University of Notre Dame.',
  },
  {
    key: 'ajey-bhir',
    name: 'Ajey Bhir',
    role: 'CFO — Chief Financial Officer',
    bio: 'Ajey is a finance and business operations executive with a passion for driving sustainable growth in early to mid-stage tech startups. Before joining Upwave, Ajey was Director of Finance & Business Operations at Entelo and Finance & Strategy Manager at Stitcher. Earlier in his career, he worked in M&A investment banking at Citigroup and strategy consulting at Deloitte Consulting.',
    extra: 'Ajey specializes in financial modeling, mergers & acquisitions, and financial analysis. He holds an MBA from the University of Michigan and a BS in Computer Science from the University of Delaware.',
  },
  {
    key: 'jess-armstrong',
    name: 'Jess Armstrong',
    role: 'EVP, Marketing — Executive Vice President of Marketing',
    bio: 'Jess brings a comprehensive background of marketing, content development, and sales enablement experience, specializing in the B2B advertising and agency marketplace. Prior to joining Upwave, Jess spent nearly a decade helping to build the fuel media space at GSTV, managing the marketing, communications, and creative/brand teams, setting strategy and building all marketing operations from the ground up. Earlier, she managed marketing programs for Channel One News, where she developed custom commercial content for brands such as Gatorade, the U.S. Army, Johnson & Johnson, State Farm, and Paramount Pictures.',
    extra: "Jess holds a Master's Degree in Advertising from the S.I. Newhouse School of Public Communications at Syracuse University, and a Bachelor's Degree in Public Relations.",
  },
  {
    key: 'george-london',
    name: 'George London',
    role: 'CTO — Chief Technology Officer',
    bio: "George is a seasoned technology leader who has spent his whole career helping companies use data to make better decisions. George started his career doing macroeconomic modeling and investment research at Bridgewater Associates (the world's largest hedge fund), and then founded a startup that used data to help consumers explore and discover music.",
    extra: "As one of Upwave's first engineering hires, George originally joined with the mission of building Upwave's statistical capabilities from scratch. Since then he has grown with the company from Head of Data, to Vice President of Engineering, and now CTO. George holds a BA in Philosophy from Yale University.",
  },
  {
    key: 'jon-stewart',
    name: 'Jon Stewart',
    role: 'EVP, Customer Success and Analytics — Executive Vice President of Customer Success and Analytics',
    bio: "Jon is a research executive with extensive experience in digital advertising. Throughout his career, he has worked in consumer and cross-media research creating advertising research products for global brands such as Google, AOL, Kia Motors, and Dr. Pepper Snapple Group. Previously, Jon led global Insights at Rocket Fuel (acquired by Sizmek in 2019) and was a Research Director at the Nielsen Company's Media Analytics division. As a recognized digital media expert, Jon has been a featured speaker at major industry events, including SXSW, IAB Newfronts, ARF, and others.",
    extra: 'Jon specializes in advertising research, custom insights, analytics, and operations. He received a BA in Mathematics and Economics from Albion College.',
  },
  {
    key: 'kendra-ingram',
    name: 'Kendra Ingram',
    role: 'SVP, People Operations and Talent Acquisition — Senior Vice President of People Operations and Talent Acquisition',
    bio: 'Kendra is a People Operations and Talent Acquisition leader who is passionate about the hands-on and strategic aspects of the people acquisition, growth, and retention of talent process. A major focus for Kendra is building and maintaining the company culture and its integration with every aspect and decision of the company. Prior to joining Upwave, Kendra spent six years as a Talent Acquisition leader in a fast-paced, high-growth payments company where she focused on end-to-end talent acquisition and building scalable talent.',
    extra: '',
  },
  {
    key: 'jeremy-obrien',
    name: "Jeremy O'Brien",
    role: 'VP, Product Management — Vice President of Product Management',
    bio: 'Jeremy is a cross-functional leader with expertise in strategy, technology, and data science who thrives on collaboration to create, iterate, and scale products that make prior tradeoffs obsolete. He has worked with executive teams at multinationals as well as investors and founder teams at start-ups, and is an inventor on several patents for the application of data to media planning and buying.',
    extra: 'Prior to joining Upwave he led cross-media analytics and measurement strategy at Mediacom for clients like Uber and Bayer; connected device strategy for pharma and healthcare clients at a digital studio acquired by greyhealth group; and was a managing director with global responsibility for technology foresight, strategic partnerships, data strategy, and product innovation at Kinetic Worldwide. Jeremy holds an MS in Data Science from CUNY, an MBA from the University of Hawaii and Japan-American Institute of Management Science, and a BA from the University of Texas at Austin.',
  },
];

function PersonCard({ person, photoUrl }: { person: typeof LEADERSHIP[number]; photoUrl?: string | null }) {
  const initials = person.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start gap-4 mb-4">
        {photoUrl ? (
          <img src={photoUrl} alt={person.name} className="h-16 w-16 shrink-0 rounded-full object-cover border border-border" />
        ) : (
          <div className="h-16 w-16 shrink-0 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center text-primary-foreground font-display font-bold text-xl">
            {initials}
          </div>
        )}
        <div className="min-w-0">
          <h3 className="font-display font-bold text-lg text-foreground leading-tight">{person.name}</h3>
          <p className="text-primary font-semibold text-sm mt-1 leading-snug">{person.role}</p>
        </div>
      </div>
      <p className="text-muted-foreground text-sm leading-relaxed">{person.bio}</p>
      {person.extra && <p className="text-muted-foreground text-sm leading-relaxed mt-3">{person.extra}</p>}
    </div>
  );
}

export default function About() {
  const navigate = useNavigate();
  const location = useLocation();
  const isDashboard = location.pathname.startsWith('/dashboard');
  const [activeTab, setActiveTab] = useState<'about' | 'services' | 'team'>('about');
  const [supportOpen, setSupportOpen] = useState(false);
  const [leadershipPhotos, setLeadershipPhotos] = useState<Record<string, string | null>>({});

  useEffect(() => {
    let mounted = true;
    supabase.from('leadership_photos').select('member_key, photo_url').then(({ data }) => {
      if (!mounted || !data) return;
      const map: Record<string, string | null> = {};
      data.forEach((r: any) => { map[r.member_key] = r.photo_url; });
      setLeadershipPhotos(map);
    });
    return () => { mounted = false; };
  }, []);

  const AboutContent = (
    <div className="flex flex-col bg-white">
      {ABOUT_PHOTOS.map((photo, idx) => (
        <img
          key={idx}
          src={photo.src}
          alt={photo.alt}
          className="w-full h-auto block m-0 p-0 align-top"
          loading={idx === 0 ? 'eager' : 'lazy'}
        />
      ))}
    </div>
  );

  return (
    <div className={isDashboard ? 'bg-background' : 'min-h-screen bg-background'}>
      {!isDashboard && (
        <nav className="fixed top-0 left-0 right-0 z-50 bg-white shadow-sm">
          <div className="container flex h-16 items-center justify-between">
            <img src={logo} alt="Upwave" className="h-12 md:h-14 object-contain cursor-pointer" onClick={() => navigate('/')} />
            <div className="hidden md:flex items-center gap-6">
              <button onClick={() => navigate('/signin')} className="text-sm font-semibold tracking-wider uppercase text-[hsl(230,40%,25%)] hover:text-primary transition-colors">Sign In</button>
              <Button onClick={() => navigate('/signup')} className="rounded-full px-6 bg-[hsl(15,90%,58%)] hover:bg-[hsl(15,90%,50%)] text-white font-bold">Get Started</Button>
            </div>
          </div>
        </nav>
      )}

      {/* Dashboard tabs */}
      {isDashboard && (
        <div className="flex gap-6 border-b border-border px-4 pt-4">
          <button onClick={() => setActiveTab('about')} className={`pb-3 text-sm font-bold uppercase tracking-wider transition-colors ${activeTab === 'about' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'}`}>About</button>
          <button onClick={() => setActiveTab('services')} className={`pb-3 text-sm font-bold uppercase tracking-wider transition-colors ${activeTab === 'services' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'}`}>Services</button>
          <button onClick={() => setActiveTab('team')} className={`pb-3 text-sm font-bold uppercase tracking-wider transition-colors ${activeTab === 'team' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'}`}>Team</button>
        </div>
      )}

      {(!isDashboard || activeTab === 'about') && (
        <div className={`${isDashboard ? 'pt-6' : 'pt-24'} pb-12`}>
          <div className="container max-w-6xl mx-auto px-4">
            {AboutContent}
          </div>
        </div>
      )}

      {/* Services Tab */}
      {isDashboard && activeTab === 'services' && (
        <div className="p-6 space-y-8">
          <section>
            <h2 className="font-display text-2xl font-bold mb-2">Our Services</h2>
            <p className="text-muted-foreground text-sm mb-6">Comprehensive digital solutions to grow your business.</p>
          </section>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { icon: Search, title: 'SEO & GEO', items: ['SEO services', 'AI Search (GEO)', 'National SEO', 'eCommerce SEO Services', 'Local SEO'] },
              { icon: Monitor, title: 'Paid Media', items: ['Paid Media (SEM/PPC)', 'Bing Ads', 'Google Ads', 'Programmatic Buying', 'Social Media Advertising'] },
              { icon: Palette, title: 'Web Development', items: ['Web Design and Development', 'eCommerce Integration', 'Conversion Rate Optimization', 'UI & UX'] },
              { icon: Megaphone, title: 'Content & PR', items: ['Content Auditing', 'Content Marketing', 'Digital PR', 'Guest Posting'] },
              { icon: Star, title: 'Branding & Creative', items: ['Brand Strategy and Design', 'Email Marketing', 'Video Marketing', 'Creative Marketing', 'Graphic Design'] },
              { icon: ShoppingCart, title: 'Amazon', items: ['Amazon Marketing', 'Amazon Seller Central', 'Amazon Vendor Central', 'Demand Side Platform (DSP)'] },
              { icon: ShoppingCart, title: 'Walmart', items: ['Walmart Marketing', 'Walmart Seller Central', 'Walmart Vendor Central', 'Demand Side Platform (DSP)'] },
              { icon: ShoppingCart, title: 'eBay', items: ['eBay Marketing', 'eBay Seller Central', 'eBay Vendor Central', 'Demand Side Platform (DSP)'] },
            ].map((service) => (
              <div key={service.title} className="rounded-xl border bg-card p-5">
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-9 w-9 rounded-lg flex items-center justify-center bg-primary">
                    <service.icon className="h-4 w-4 text-primary-foreground" />
                  </div>
                  <h3 className="font-display font-bold text-base text-primary">{service.title}</h3>
                </div>
                <ul className="space-y-1.5 mb-4">
                  {service.items.map((item) => (
                    <li key={item} className="text-muted-foreground text-sm flex items-start gap-1.5">
                      <span className="mt-1.5 shrink-0">·</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <button className="text-primary text-sm font-bold hover:underline flex items-center gap-1">
                  All {service.title} Services <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <section className="rounded-xl bg-primary/5 border border-primary/20 p-8 text-center">
            <h3 className="font-display text-xl font-bold mb-2">Ready to get started?</h3>
            <p className="text-muted-foreground text-sm mb-4">Contact our team to discuss how we can help your business grow.</p>
            <Button onClick={() => setSupportOpen(true)} className="rounded-full px-8 bg-primary hover:bg-primary/90 text-primary-foreground font-bold">
              Talk To Our Team <ArrowUpRight className="ml-2 h-4 w-4" />
            </Button>
          </section>
        </div>
      )}

      {/* Team Tab */}
      {isDashboard && activeTab === 'team' && (
        <div className="p-6 space-y-6">
          <section className="text-center mb-2">
            <h2 className="font-display text-2xl md:text-3xl font-bold mb-2">The Leadership Team</h2>
            <p className="text-muted-foreground text-sm">Meet the leaders behind Upwave.</p>
          </section>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {LEADERSHIP.map((p) => <PersonCard key={p.key} person={p} photoUrl={leadershipPhotos[p.key]} />)}
          </div>
        </div>
      )}

      {!isDashboard && (
        <>
          <footer className="bg-[hsl(230,50%,10%)] border-t border-white/10 pt-16 pb-8">
            <div className="container">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
                <div>
                  <img src={footerLogo} alt="Upwave" className="h-10 mb-4 object-contain" />
                  <p className="text-white/50 text-sm leading-relaxed">
                    Upwave is a globally acclaimed digital marketing agency that helps businesses fulfill their potential by leveraging integrated digital marketing solutions executed by top industry talent.
                  </p>
                </div>
                <div>
                  <h4 className="font-display font-bold text-white mb-4">Where to?</h4>
                  {['About', 'Services', 'Blog', 'Whitepapers', 'Work With Us'].map(link => (
                    <a key={link} href="#" className="block text-white/50 text-sm hover:text-white transition-colors py-1">{link}</a>
                  ))}
                </div>
                <div>
                  <h4 className="font-display font-bold text-white mb-4">Get in Touch</h4>
                  <p className="text-white/50 text-sm mb-3">1160 Battery Street East, Suite 100, San Francisco, CA 94111</p>
                  <a href="mailto:support@upwave.work" className="text-white/70 text-sm underline hover:text-white">support@upwave.work</a>
                </div>
                <div>
                  <h4 className="font-display font-bold text-white mb-4">Newsletter</h4>
                  <p className="text-white/50 text-sm mb-3">Subscribe to our weekly newsletter today!</p>
                  <input type="email" placeholder="Enter your email address here" className="w-full rounded-lg bg-white/10 border border-white/20 px-4 py-2 text-sm text-white placeholder:text-white/40 mb-3" />
                  <Button className="w-full rounded-full bg-[hsl(15,90%,58%)] hover:bg-[hsl(15,90%,50%)] text-white font-bold">SUBMIT</Button>
                </div>
              </div>
              <div className="border-t border-white/10 pt-6 text-center text-white/30 text-xs">
                © {new Date().getFullYear()} Upwave. All rights reserved.
              </div>
            </div>
          </footer>
          <FloatingSupport />
        </>
      )}
      <SupportModal open={supportOpen} onOpenChange={setSupportOpen} />
    </div>
  );
}
