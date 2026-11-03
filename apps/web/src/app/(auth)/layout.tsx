import { Logo } from "@/components/brand/Logo";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 bg-ivory-100 text-stone-900">
      <div className="w-full max-w-md">
        <div className="text-center mb-8 flex flex-col items-center">
          <Logo size="lg" href="/" className="mb-3" />
          <p className="text-xs text-stone-500 font-medium">
            Commercial Digital Advertising &amp; Dedicated Standee Network
          </p>
        </div>

        <div className="bg-white border border-ivory-300 rounded-2xl p-8 shadow-sm shadow-stone-200/50">
          {children}
        </div>

        <div className="text-center mt-6 text-[11px] text-stone-400">
          &copy; {new Date().getFullYear()} AdScreen Platform. Dedicated Standee &amp; Screen Management.
        </div>
      </div>
    </div>
  );
}
