import Link from "next/link";

const features = [
  { title: "Know where every asset is", text: "Track ownership, location, condition and lifecycle from one record.", icon: "pin" },
  { title: "Share without the shuffle", text: "Allocate and book resources while the system prevents conflicts.", icon: "calendar" },
  { title: "Keep maintenance moving", text: "Route requests, approvals and repairs through a clear workflow.", icon: "tool" },
];

const plans = [
  { name: "Starter", audience: "Small teams", price: "999", features: ["Up to 25 employees", "Up to 5 departments", "Up to 250 assets", "Asset allocation and tracking", "Resource booking", "Basic maintenance requests"] },
  { name: "Growth", audience: "Growing teams", price: "2,999", featured: true, features: ["Up to 100 employees", "Up to 20 departments", "Up to 1,500 assets", "Everything in Starter", "Asset transfer approvals", "Audit management", "Advanced reports and analytics"] },
  { name: "Business", audience: "Larger organizations", price: "6,999", features: ["Up to 300 employees", "Up to 50 departments", "Up to 5,000 assets", "Everything in Growth", "Advanced audit logs", "Organization-wide analytics", "Priority support"] },
];

function Icon({ name }: { name: string }) {
  if (name === "pin") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s6-5.1 6-11a6 6 0 1 0-12 0c0 5.9 6 11 6 11Z"/><circle cx="12" cy="10" r="2.2"/></svg>;
  if (name === "calendar") return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 9h18"/></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.7 6.3 3-3 3 3-3 3M13 8l5 5M4 20l8.5-8.5"/><path d="M3 20h5"/></svg>;
}

export default function Home() {
  return (
    <>
      <header className="nav">
        <div className="container nav-inner">
          <Link className="brand" href="/" aria-label="AssetFlow home"><span className="brand-mark" aria-hidden="true">AF</span><span>AssetFlow</span></Link>
          <nav aria-label="Main navigation"><a href="#platform">Platform</a><a href="#pricing">Pricing</a><a href="#about">About</a></nav>
          <div className="nav-actions"><Link className="text-action" href="/login">Login</Link><Link className="btn btn-ink" href="/signup">Get started</Link></div>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <h1>Everything your assets need, in one place.</h1>
              <p>AssetFlow gives teams a clear view of what they own, who has it and what needs attention.</p>
              <div className="hero-actions" id="get-started"><Link className="btn btn-ink" href="/signup">Get started</Link><a className="btn btn-card" href="#platform">Explore platform</a></div>
            </div>
            <div className="desk-workspace" aria-label="AssetFlow dashboard preview">
              <div className="workspace-bar"><span>Asset overview</span><span className="workspace-status">Live</span></div>
              <div className="metric-row">
                <div><strong>248</strong><span>Total assets</span></div>
                <div><strong>184</strong><span>Allocated</span></div>
                <div><strong>08</strong><span>Maintenance</span></div>
              </div>
              <div className="workspace-grid">
                <div className="activity-sheet">
                  <div className="sheet-heading"><span>Utilization</span><small>This month</small></div>
                  <div className="chart" aria-hidden="true">{[34,52,42,68,58,82,72,88,64,76].map((height,index)=><i key={index} style={{height:`${height}%`}}/> )}</div>
                </div>
                <div className="notice-sheet"><span className="notice-label">Next action</span><strong>MacBook Pro</strong><p>Transfer approval is ready for review.</p><button type="button">Review transfer</button></div>
              </div>
            </div>
          </div>
        </section>

        <section className="features" id="platform">
          <div className="container">
            <div className="section-heading"><h2>A clearer way to manage physical resources.</h2><p>From registration to allocation, maintenance and audit, keep the whole lifecycle connected.</p></div>
            <div className="feature-list">
              {features.map((feature)=><article key={feature.title}><div className="feature-icon"><Icon name={feature.icon}/></div><h3>{feature.title}</h3><p>{feature.text}</p></article>)}
            </div>
          </div>
        </section>

        <section className="workflow" id="about">
          <div className="container workflow-grid">
            <div className="workflow-copy"><h2>Right asset. Right person. Right now.</h2><p>Give teams the information they need to allocate, return, transfer and maintain assets without chasing spreadsheets.</p><a className="btn btn-card" href="#pricing">View plans</a></div>
            <div className="workflow-board">
              <div className="workflow-row"><span>01</span><div><strong>Register</strong><p>Add assets, documents and ownership.</p></div></div>
              <div className="workflow-row"><span>02</span><div><strong>Allocate</strong><p>Assign with clear dates and accountability.</p></div></div>
              <div className="workflow-row"><span>03</span><div><strong>Maintain</strong><p>Resolve requests and keep history.</p></div></div>
            </div>
          </div>
        </section>

        <section className="pricing" id="pricing">
          <div className="container">
            <div className="section-heading pricing-heading"><h2>Simple plans for every stage.</h2><p>Choose the capacity your organization needs today.</p></div>
            <div className="plan-grid">
              {plans.map((plan)=><article className={plan.featured?"plan plan-featured":"plan"} key={plan.name}>
                {plan.featured&&<span className="plan-mark">Popular</span>}
                <div className="plan-head"><h3>{plan.name}</h3><p>{plan.audience}</p></div>
                <div className="price"><small>₹</small><strong>{plan.price}</strong><span>/ month</span></div>
                <ul>{plan.features.map((feature)=><li key={feature}>{feature}</li>)}</ul>
                <Link className={plan.featured?"btn btn-ink":"btn btn-card"} href="/signup">Get started</Link>
              </article>)}
            </div>
          </div>
        </section>
      </main>
      <footer><div className="container footer-inner"><Link className="brand" href="/" aria-label="AssetFlow home"><span className="brand-mark" aria-hidden="true">AF</span><span>AssetFlow</span></Link><p>One place for every asset and resource.</p><div className="footer-links"><a href="#platform">Platform</a><a href="#pricing">Pricing</a><Link href="/login">Login</Link></div></div></footer>
    </>
  );
}
