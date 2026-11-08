import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowUpRight, ArrowRight, Hexagon, Flame, Coffee, Link2, Fingerprint, Plus, Minus } from 'lucide-react';

const BATCHES = [
  {
    id: '№ 0047',
    name: 'Yirgacheffe Idido',
    origin: 'Gedeb, Ethiopia',
    process: 'Washed · Heirloom',
    roast: '14 Mar 2025',
    supply: '240 / 240',
    price: '0.041 ETH',
    hash: '0x7f3a…c91d',
    cup: '88.75',
    notes: 'Bergamot, apricot stone, jasmine water. First crack at 9:42, dropped at 11:08 — a roast curve we rewrote eleven times before signing it to chain.',
    drop: '11:08',
    charge: '198°C',
  },
  {
    id: '№ 0046',
    name: 'Huila Pink Bourbon',
    origin: 'San Agustín, Colombia',
    process: 'Honey · Pink Bourbon',
    roast: '02 Mar 2025',
    supply: '187 / 200',
    price: '0.038 ETH',
    hash: '0x3be1…aa07',
    cup: '87.50',
    notes: 'Raspberry preserve, cane syrup, rose hip. A slow Maillard hold — ninety extra seconds — that the ledger will remember longer than we will.',
    drop: '11:46',
    charge: '202°C',
  },
  {
    id: '№ 0045',
    name: 'Gesha Village Lot 8',
    origin: 'Bench Maji, Ethiopia',
    process: 'Natural · Gesha 1931',
    roast: '21 Feb 2025',
    supply: '96 / 96',
    price: '0.115 ETH',
    hash: '0x91c4…f2e8',
    cup: '90.25',
    notes: 'Lychee, white peony, cacao nib. Ninety-six lots, ninety-six hashes, zero excuses. Sold through in forty minutes; the provenance is forever.',
    drop: '10:51',
    charge: '194°C',
  },
  {
    id: '№ 0044',
    name: 'Kayanza Long Miles',
    origin: 'Kayanza, Burundi',
    process: 'Double Washed',
    roast: '11 Feb 2025',
    supply: '300 / 300',
    price: '0.029 ETH',
    hash: '0x5d20…b4c3',
    cup: '86.25',
    notes: 'Blackcurrant, clove, demerara. Our workhorse espresso, now with a paper trail that doesn’t fit on paper.',
    drop: '11:55',
    charge: '205°C',
  },
];

const PROTOCOL = [
  {
    n: '01',
    title: 'Harvest',
    icon: Fingerprint,
    body: 'Every lot is fingerprinted at origin — farm coordinates, picking date, moisture content — and committed to chain before it leaves the washing station.',
  },
  {
    n: '02',
    title: 'Roast',
    icon: Flame,
    body: 'The full roast curve, second by second, is hashed at drop. Charge temp, rate of rise, development ratio. The machine signs its own work.',
  },
  {
    n: '03',
    title: 'Mint',
    icon: Hexagon,
    body: 'Each retail bag mints a token bound to its batch hash. Hold it, trade it, or burn it for a private cupping at the roastery bar.',
  },
  {
    n: '04',
    title: 'Pour',
    icon: Coffee,
    body: 'Scan the bag, read the ledger. Origin to cup in fourteen verifiable steps — because “single origin” should be a fact, not a font choice.',
  },
];

const TICKER = [
  'BATCH 0047 · YIRGACHEFFE IDIDO · 0x7f3a…c91d',
  'ROAST CURVE SIGNED 14:02 UTC',
  'BATCH 0046 · HUILA PINK BOURBON · 0x3be1…aa07',
  '96 / 96 GESHA LOTS MINTED',
  'PROVENANCE BLOCK № 19,204,117',
  'BATCH 0044 · KAYANZA · FULLY ALLOCATED',
];

export default function App() {
  const [selected, setSelected] = useState(0);
  const [openFaq, setOpenFaq] = useState(0);
  const [connected, setConnected] = useState(false);
  const batch = BATCHES[selected];

  return (
    <div className="min-h-screen bg-[#F2ECDF] text-[#1C1510] antialiased selection:bg-[#B0571F] selection:text-[#F2ECDF]">
      <link
        href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300;9..144,400;9..144,500;9..144,600&family=Archivo+Narrow:wght@500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400&family=Space+Mono:wght@400;700&display=swap"
        rel="stylesheet"
      />
      <style
        dangerouslySetInnerHTML={{
          __html: `
        .serif { font-family: 'Fraunces', serif; }
        .grot { font-family: 'Archivo Narrow', sans-serif; }
        .body-serif { font-family: 'Newsreader', serif; }
        .mono { font-family: 'Space Mono', monospace; }
        .paper-grain {
          background-image: radial-gradient(rgba(28,21,16,0.045) 1px, transparent 1px);
          background-size: 4px 4px;
        }
        @keyframes ticker { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        .ticker-track { animation: ticker 38s linear infinite; }
        .strike-rust { text-decoration: line-through; text-decoration-color: #B0571F; text-decoration-thickness: 2px; }
        .dropcap::first-letter {
          font-family: 'Fraunces', serif;
          font-weight: 600;
          float: left;
          font-size: 5.2rem;
          line-height: 0.82;
          padding-right: 0.65rem;
          padding-top: 0.35rem;
          color: #B0571F;
        }
        .vert-text { writing-mode: vertical-rl; }
        ::-webkit-scrollbar { width: 10px; }
        ::-webkit-scrollbar-track { background: #F2ECDF; }
        ::-webkit-scrollbar-thumb { background: #1C1510; border: 3px solid #F2ECDF; }
      `,
        }}
      />

      {/* ===== TOP RULE / META BAR ===== */}
      <div className="grot border-b border-[#1C1510] text-[11px] tracking-[0.18em] uppercase">
        <div className="max-w-[1400px] mx-auto px-4 md:px-8 flex items-center justify-between h-9">
          <span>Vol. II — The Rebrand Issue</span>
          <span className="hidden md:block">On-chain provenance for hand-roasted coffee</span>
          <span className="mono normal-case tracking-tight">Block № 19,204,117</span>
        </div>
      </div>

      {/* ===== NAV ===== */}
      <header className="border-b border-[#1C1510] sticky top-0 bg-[#F2ECDF]/95 backdrop-blur-sm z-50">
        <div className="max-w-[1400px] mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Hexagon size={18} strokeWidth={2.2} className="text-[#B0571F]" />
            <span className="grot font-bold tracking-[0.22em] text-sm uppercase">Ember &amp; Ledger</span>
          </div>
          <nav className="grot hidden md:flex items-center gap-8 text-[12px] font-semibold tracking-[0.2em] uppercase">
            {['The Rebrand', 'Protocol', 'Batches', 'Roastery'].map((l) => (
              <a key={l} href="#" className="relative group">
                {l}
                <span className="absolute -bottom-1 left-0 w-0 h-[2px] bg-[#B0571F] transition-all duration-300 group-hover:w-full" />
              </a>
            ))}
          </nav>
          <button
            onClick={() => setConnected(!connected)}
            className="grot text-[12px] font-bold tracking-[0.18em] uppercase border border-[#1C1510] px-5 py-2.5 hover:bg-[#1C1510] hover:text-[#F2ECDF] transition-colors duration-300"
          >
            {connected ? <span className="mono normal-case tracking-tight">0xC4f…e21A</span> : 'Connect Wallet'}
          </button>
        </div>
      </header>

      {/* ===== HERO MASTHEAD ===== */}
      <section className="border-b border-[#1C1510] paper-grain">
        <div className="max-w-[1400px] mx-auto px-4 md:px-8 pt-14 pb-0">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="grot text-[12px] font-semibold tracking-[0.3em] uppercase text-[#B0571F] mb-6"
          >
            <span className="strike-rust text-[#1C1510]/50 mr-3">Hartwell Roasting Co.</span> is now —
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.1 }}
            className="serif font-light leading-[0.88] tracking-tight text-[16vw] md:text-[11.5vw] lg:text-[10.2vw]"
          >
            Ember<span className="text-[#B0571F]">&amp;</span>Ledger
          </motion.h1>

          <div className="grid grid-cols-12 mt-10 border-t border-[#1C1510]">
            {/* left column — manifesto teaser */}
            <div className="col-span-12 md:col-span-4 border-b md:border-b-0 md:border-r border-[#1C1510] py-8 pr-0 md:pr-8">
              <p className="grot text-[11px] font-semibold tracking-[0.25em] uppercase mb-4 text-[#1C1510]/60">
                Editor's Note · Spring 2025
              </p>
              <p className="body-serif text-[1.15rem] leading-[1.55]">
                For nine years we roasted coffee and asked you to take our word for it. Today we stop asking.
                Every lot, every curve, every gram — written to a ledger no one can edit, not even us.
              </p>
              <a href="#" className="grot inline-flex items-center gap-2 mt-6 text-[12px] font-bold tracking-[0.2em] uppercase group">
                Read the manifesto
                <ArrowRight size={14} className="transition-transform duration-300 group-hover:translate-x-1.5" />
              </a>
            </div>

            {/* center — image */}
            <div className="col-span-12 md:col-span-5 border-b md:border-b-0 md:border-r border-[#1C1510] relative">
              <img
                src="https://images.unsplash.com/photo-1442550528053-c431ecb55509?w=1200&h=900&fit=crop"
                alt="Roastery"
                className="w-full h-[320px] md:h-[460px] object-cover grayscale-[35%] contrast-[1.05]"
              />
              <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-4 py-2 bg-[#1C1510] text-[#F2ECDF]">
                <span className="grot text-[10px] tracking-[0.25em] uppercase">Fig. 01 — The drum, mid-roast</span>
                <span className="mono text-[10px]">204.6°C</span>
              </div>
            </div>

            {/* right — ledger card */}
            <div className="col-span-12 md:col-span-3 py-8 md:pl-8 flex flex-col justify-between">
              <div>
                <p className="grot text-[11px] font-semibold tracking-[0.25em] uppercase mb-5 text-[#1C1510]/60">
                  Latest signed roast
                </p>
                <p className="serif text-3xl leading-tight mb-1">Yirgacheffe Idido</p>
                <p className="mono text-[11px] text-[#B0571F] mb-6">0x7f3a4e9b…c91d ✓ verified</p>
                <dl className="space-y-0 text-[13px]">
                  {[
                    ['Charge', '198°C'],
                    ['First crack', '9:42'],
                    ['Drop', '11:08'],
                    ['Dev. ratio', '18.4%'],
                    ['Cup score', '88.75'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between border-b border-dotted border-[#1C1510]/40 py-1.5">
                      <dt className="grot uppercase tracking-[0.15em] text-[11px] text-[#1C1510]/70">{k}</dt>
                      <dd className="mono text-[12px]">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <button className="grot mt-8 w-full bg-[#B0571F] text-[#F2ECDF] py-3.5 text-[12px] font-bold tracking-[0.2em] uppercase hover:bg-[#1C1510] transition-colors duration-300 flex items-center justify-center gap-2">
                Mint this batch <ArrowUpRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ===== TICKER ===== */}
      <div className="border-b border-[#1C1510] bg-[#1C1510] text-[#F2ECDF] overflow-hidden py-2.5">
        <div className="ticker-track flex whitespace-nowrap w-max">
          {[...TICKER, ...TICKER].map((t, i) => (
            <span key={i} className="mono text-[11px] tracking-wide flex items-center">
              <span className="px-6">{t}</span>
              <span className="text-[#B0571F]">◆</span>
            </span>
          ))}
        </div>
      </div>

      {/* ===== MANIFESTO ===== */}
      <section className="border-b border-[#1C1510]">
        <div className="max-w-[1400px] mx-auto px-4 md:px-8 grid grid-cols-12">
          <div className="hidden md:flex col-span-1 border-r border-[#1C1510] items-start justify-center py-12">
            <span className="grot vert-text text-[11px] tracking-[0.4em] uppercase text-[#1C1510]/50">
              I. Why we changed our name
            </span>
          </div>
          <div className="col-span-12 md:col-span-7 border-b md:border-b-0 md:border-r border-[#1C1510] py-12 md:py-16 md:pr-12">
            <h2 className="serif text-4xl md:text-6xl leading-[1.02] mb-10">
              Craft was never the problem.<br />
              <span className="italic font-light">Trust was.</span>
            </h2>
            <div className="md:columns-2 gap-10 body-serif text-[1.05rem] leading-[1.6] text-[#1C1510]/85">
              <p className="dropcap mb-5">
                Hartwell was a good name for a roastery. It sounded like oak shelves and burlap sacks, and for nine
                years it carried us from a garage Probat to a forty-kilo Loring. But somewhere between the third
                “transparency report” and the hundredth shrug at the word <em>traceable</em>, we realized the
                industry’s favorite adjectives had become decoration.
              </p>
              <p className="mb-5">
                So we rebuilt the company around a ledger instead of a logo. Ember &amp; Ledger is the same eleven
                people, the same drum, the same obsessive cuppings at 7 a.m. — but now every claim we make is a
                hash you can check, not a paragraph you have to believe.
              </p>
              <p>
                We are not a token with a coffee problem. We are a roastery with a record-keeping obsession,
                and the chain just happens to be the best filing cabinet ever built. The beans come first.
                They always will.
              </p>
            </div>
            <div className="mt-10 flex items-center gap-4">
              <div className="h-px flex-1 bg-[#1C1510]/30" />
              <span className="serif italic text-lg">— M. Hartwell, Head Roaster &amp; Co-founder</span>
            </div>
          </div>
          <div className="col-span-12 md:col-span-4 py-12 md:py-16 md:pl-12">
            <img
              src="https://images.unsplash.com/photo-1511920170033-f8396924c348?w=800&h=1000&fit=crop"
              alt="Pour"
              className="w-full h-[340px] object-cover grayscale-[30%] mb-3"
            />
            <p className="grot text-[10px] tracking-[0.25em] uppercase text-[#1C1510]/60 mb-10">
              Fig. 02 — Cupping table, batch № 0047
            </p>
            <div className="grid grid-cols-2 gap-px bg-[#1C1510] border border-[#1C1510]">
              {[
                ['9', 'years roasting'],
                ['1,847', 'roasts signed'],
                ['14', 'origin partners'],
                ['0', 'edited records'],
              ].map(([n, l]) => (
                <div key={l} className="bg-[#F2ECDF] p-5">
                  <p className="serif text-4xl">{n}</p>
                  <p className="grot text-[10px] tracking-[0.2em] uppercase mt-1 text-[#1C1510]/60">{l}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ===== PROTOCOL ===== */}
      <section className="border-b border-[#1C1510] bg-[#E9E1CF]">
        <div className="max-w-[1400px] mx-auto px-4 md:px-8 py-14 md:py-20">
          <div className="flex items-end justify-between mb-12 flex-wrap gap-4">
            <h2 className="serif text-4xl md:text-6xl leading-none">
              The Provenance<br />Protocol
            </h2>
            <p className="grot text-[11px] tracking-[0.3em] uppercase text-[#1C1510]/60 max-w-[280px]">
              Four signatures between the cherry and your cup. No middlemen, no marketing copy.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 border-t border-l border-[#1C1510]">
            {PROTOCOL.map((s, i) => {
              const Icon = s.icon;
              return (
                <motion.div
                  key={s.n}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: i * 0.08 }}
                  className="border-r border-b border-[#1C1510] p-7 group hover:bg-[#1C1510] hover:text-[#F2ECDF] transition-colors duration-400"
                >
                  <div className="flex items-center justify-between mb-12">
                    <span className="serif text-5xl font-light text-[#B0571F]">{s.n}</span>
                    <Icon size={22} strokeWidth={1.6} className="opacity-60" />
                  </div>
                  <h3 className="grot text-sm font-bold tracking-[0.25em] uppercase mb-3">{s.title}</h3>
                  <p className="body-serif text-[0.97rem] leading-[1.55] opacity-80">{s.body}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===== BATCH LEDGER ===== */}
      <section className="border-b border-[#1C1510]">
        <div className="max-w-[1400px] mx-auto px-4 md:px-8 py-14 md:py-20">
          <div className="flex items-baseline justify-between mb-10 flex-wrap gap-3">
            <h2 className="serif text-4xl md:text-6xl">The Batch Ledger</h2>
            <span className="mono text-[12px] text-[#B0571F]">// live from the roastery, signed at drop</span>
          </div>

          <div className="grid grid-cols-12 border border-[#1C1510]">
            {/* table */}
            <div className="col-span-12 lg:col-span-7 lg:border-r border-[#1C1510]">
              <div className="grot grid grid-cols-12 text-[10px] font-bold tracking-[0.2em] uppercase border-b border-[#1C1510] bg-[#1C1510] text-[#F2ECDF] px-5 py-3">
                <span className="col-span-2">Batch</span>
                <span className="col-span-4">Lot</span>
                <span className="col-span-3">Roasted</span>
                <span className="col-span-2">Supply</span>
                <span className="col-span-1 text-right">Mint</span>
              </div>
              {BATCHES.map((b, i) => (
                <button
                  key={b.id}
                  onClick={() => setSelected(i)}
                  className={`w-full grid grid-cols-12 items-center px-5 py-5 text-left border-b border-[#1C1510]/30 last:border-b-0 transition-colors duration-200 ${
                    selected === i ? 'bg-[#B0571F]/10' : 'hover:bg-[#1C1510]/[0.04]'
                  }`}
                >
                  <span className="col-span-2 mono text-[12px]">{b.id}</span>
                  <span className="col-span-4">
                    <span className="serif text-lg leading-tight block">{b.name}</span>
                    <span className="grot text-[10px] tracking-[0.2em] uppercase text-[#1C1510]/55">{b.origin}</span>
                  </span>
                  <span className="col-span-3 mono text-[12px]">{b.roast}</span>
                  <span className="col-span-2 mono text-[12px]">{b.supply}</span>
                  <span className="col-span-1 flex justify-end">
                    <span
                      className={`w-7 h-7 border border-[#1C1510] flex items-center justify-center transition-colors ${
                        selected === i ? 'bg-[#B0571F] border-[#B0571F] text-[#F2ECDF]' : ''
                      }`}
                    >
                      <ArrowUpRight size={13} />
                    </span>
                  </span>
                </button>
              ))}
            </div>

            {/* detail */}
            <div className="col-span-12 lg:col-span-5 bg-[#1C1510] text-[#F2ECDF] p-8 md:p-10 relative overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.div
                  key={batch.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.35 }}
                >
                  <div className="flex items-center justify-between mb-8">
                    <span className="grot text-[11px] tracking-[0.3em] uppercase text-[#F2ECDF]/50">Roast Note</span>
                    <span className="mono text-[11px] text-[#B0571F]">{batch.hash}</span>
                  </div>
                  <h3 className="serif text-4xl md:text-5xl leading-[1.02] mb-2">{batch.name}</h3>
                  <p className="grot text-[11px] tracking-[0.25em] uppercase text-[#F2ECDF]/60 mb-8">
                    {batch.origin} · {batch.process}
                  </p>
                  <p className="body-serif text-[1.05rem] leading-[1.6] text-[#F2ECDF]/80 mb-8">{batch.notes}</p>
                  <div className="grid grid-cols-3 gap-px bg-[#F2ECDF]/20 border border-[#F2ECDF]/20 mb-8">
                    {[
                      ['Cup score', batch.cup],
                      ['Charge', batch.charge],
                      ['Drop', batch.drop],
                    ].map(([k, v]) => (
                      <div key={k} className="bg-[#1C1510] p-4">
                        <p className="mono text-xl">{v}</p>
                        <p className="grot text-[9px] tracking-[0.2em] uppercase text-[#F2ECDF]/50 mt-1">{k}</p>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-3">
                    <button className="grot flex-1 bg-[#B0571F] py-4 text-[12px] font-bold tracking-[0.2em] uppercase hover:bg-[#F2ECDF] hover:text-[#1C1510] transition-colors duration-300">
                      Mint — {batch.price}
                    </button>
                    <button className="border border-[#F2ECDF]/40 p-4 hover:border-[#F2ECDF] transition-colors">
                      <Link2 size={16} />
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      {/* ===== FAQ / FINE PRINT ===== */}
      <section className="border-b border-[#1C1510]">
        <div className="max-w-[1400px] mx-auto px-4 md:px-8 grid grid-cols-12">
          <div className="col-span-12 md:col-span-4 md:border-r border-[#1C1510] py-12 md:py-16 md:pr-10">
            <h2 className="serif text-4xl md:text-5xl leading-[1.05] mb-6">
              Questions we<br />get at the bar
            </h2>
            <p className="body-serif text-[1.02rem] leading-[1.6] text-[#1C1510]/75">
              Asked over flat whites, answered without jargon. If yours isn’t here, the roastery door on Calder
              Street is open Tuesday through Sunday.
            </p>
          </div>
          <div className="col-span-12 md:col-span-8 md:pl-10 py-6 md:py-10">
            {[
              ['Do I need a wallet to buy your coffee?', 'No. Bags still sell for cash and card at the roastery and every stockist. The token is the receipt and the record — never the gate.'],
              ['What does holding a Roast Note actually get me?', 'Verified provenance, a transferable claim on that batch, early allocation on rare lots like the Gesha Village drops, and a standing invitation to quarterly cuppings — burn the note for a seat.'],
              ['Which chain, and what about the energy cost?', 'We sign to a proof-of-stake L2. One year of our on-chain activity uses less electricity than a single afternoon of the Loring running. We measured. Of course we measured.'],
              ['What happens to the old Hartwell bags?', 'The last Hartwell-labelled run — batch № 0043 — was archived on-chain as the final entry under the old name. A few hundred bags exist. We suspect they’ll outlive us.'],
            ].map(([q, a], i) => (
              <div key={q} className="border-b border-[#1C1510]/30 last:border-b-0">
                <button
                  onClick={() => setOpenFaq(openFaq === i ? -1 : i)}
                  className="w-full flex items-center justify-between py-6 text-left group"
                >
                  <span className="serif text-xl md:text-2xl pr-6 group-hover:text-[#B0571F] transition-colors">{q}</span>
                  {openFaq === i ? <Minus size={18} className="shrink-0 text-[#B0571F]" /> : <Plus size={18} className="shrink-0" />}
                </button>
                <AnimatePresence>
                  {openFaq === i && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3 }}
                      className="overflow-hidden"
                    >
                      <p className="body-serif text-[1.02rem] leading-[1.6] text-[#1C1510]/75 pb-7 max-w-[60ch]">{a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== FINAL CTA ===== */}
      <section className="border-b border-[#1C1510] bg-[#B0571F] text-[#F2ECDF] paper-grain">
        <div className="max-w-[1400px] mx-auto px-4 md:px-8 py-20 md:py-28 text-center">
          <p className="grot text-[12px] tracking-[0.35em] uppercase mb-8 opacity-80">The genesis allocation closes 30 April</p>
          <h2 className="serif font-light text-5xl md:text-7xl lg:text-8xl leading-[0.95] max-w-[16ch] mx-auto">
            Drink the coffee. Keep the record.
          </h2>
          <div className="mt-12 flex items-center justify-center gap-4 flex-wrap">
            <button className="grot bg-[#1C1510] text-[#F2ECDF] px-10 py-4 text-[12px] font-bold tracking-[0.25em] uppercase hover:bg-[#F2ECDF] hover:text-[#1C1510] transition-colors duration-300">
              Mint a Roast Note
            </button>
            <button className="grot border border-[#F2ECDF] px-10 py-4 text-[12px] font-bold tracking-[0.25em] uppercase hover:bg-[#F2ECDF] hover:text-[#B0571F] transition-colors duration-300">
              Visit the roastery
            </button>
          </div>
        </div>
      </section>

      {/* ===== FOOTER ===== */}
      <footer className="bg-[#1C1510] text-[#F2ECDF]">
        <div className="max-w-[1400px] mx-auto px-4 md:px-8 py-14">
          <div className="grid grid-cols-12 gap-y-10 pb-12 border-b border-[#F2ECDF]/15">
            <div className="col-span-12 md:col-span-5">
              <div className="flex items-center gap-3 mb-5">
                <Hexagon size={16} className="text-[#B0571F]" />
                <span className="grot font-bold tracking-[0.22em] text-sm uppercase">Ember &amp; Ledger</span>
              </div>
              <p className="body-serif text-[#F2ECDF]/60 leading-[1.6] max-w-[40ch]">
                Roasted on Calder Street, Portland. Signed to chain at the moment of drop. Formerly — and forever
                fondly — Hartwell Roasting Co.
              </p>
            </div>
            {[
              ['Roastery', ['Visit the bar', 'Wholesale', 'Subscriptions', 'Cupping calendar']],
              ['Protocol', ['Batch explorer', 'Contract audit', 'Documentation', 'Genesis terms']],
              ['Dispatch', ['Journal', 'Roast reports', 'Origin trips', 'Press kit']],
            ].map(([h, links]) => (
              <div key={h} className="col-span-6 md:col-span-2">
                <p className="grot text-[11px] font-bold tracking-[0.25em] uppercase mb-4 text-[#B0571F]">{h}</p>
                <ul className="space-y-2.5">
                  {links.map((l) => (
                    <li key={l}>
                      <a href="#" className="body-serif text-[0.95rem] text-[#F2ECDF]/60 hover:text-[#F2ECDF] transition-colors">{l}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="col-span-6 md:col-span-1 flex md:justify-end">
              <span className="grot vert-text text-[10px] tracking-[0.4em] uppercase text-[#F2ECDF]/40">Est. 2016 — Re-minted 2025</span>
            </div>
          </div>
          <div className="pt-6 flex items-center justify-between flex-wrap gap-3">
            <span className="mono text-[10px] text-[#F2ECDF]/40">© 2025 Ember &amp; Ledger Roasting Cooperative · Contract 0xE4B8…7A1f</span>
            <span className="grot text-[10px] tracking-[0.3em] uppercase text-[#F2ECDF]/40">Vol. II · Printed nowhere, recorded everywhere</span>
          </div>
        </div>
      </footer>
    </div>
  );
}