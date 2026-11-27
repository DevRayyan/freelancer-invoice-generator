const base = import.meta.env.BASE_URL

export default function Header() {
  return (
    <header className="no-print border-b border-gray-200 bg-white/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <a href={base} aria-label="Freelancer Invoice home">
          <img src={`${base}brand/invoice-logo.svg`} alt="Freelancer Invoice" className="h-8 w-auto sm:h-9" />
        </a>
        <a href="https://github.com/DevRayyan/freelancer-invoice-generator" target="_blank" rel="noreferrer" className="btn-ghost !px-3 !py-2">
          GitHub
        </a>
      </div>
    </header>
  )
}
