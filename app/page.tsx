import { BilliardGame } from "./components/BilliardGame";

export default function Home() {
  return (
    <main className="flex flex-col min-h-screen w-full bg-gradient-to-b from-zinc-900 via-zinc-950 to-black text-zinc-100 antialiased overflow-x-hidden">
      <div className="flex-1 w-full max-w-7xl mx-auto py-6 sm:py-10">
        <BilliardGame />
      </div>
      <footer className="w-full text-center py-6 text-xs text-zinc-600 border-t border-white/5 bg-zinc-950/80">
        © {new Date().getFullYear()} Premium 2D Billiards. Designed for Web Browsers. All rights reserved.
      </footer>
    </main>
  );
}
