import { Logo } from "@/components/brand/Logo";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 bg-white text-neutral-900 font-sans">
      <div className="w-full max-w-md">
        <div className="text-center mb-8 flex flex-col items-center">
          <Logo size="lg" href="http://localhost:3001" className="mb-3" />
          <p className="text-xs text-neutral-500 font-medium">
            Commercial Digital Advertising &amp; Standee Management
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-2xl p-8 shadow-sm">
          {children}
        </div>

        <div className="text-center mt-6 text-[11px] text-neutral-400">
          &copy; {new Date().getFullYear()} AdScreen Platform.
        </div>
      </div>
    </div>
  );
}
