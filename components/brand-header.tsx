import Image from "next/image";

export default function BrandHeader() {
  return (
    <div className="flex flex-col items-center gap-3">
      <Image
        src="/brand/mundieapplogo-trimmed.png"
        alt="Mundie"
        width={96}
        height={96}
        priority
        className="h-auto w-auto max-w-[32%]"
      />
      <p className="text-sm text-muted-foreground">Your world welcomed</p>
    </div>
  );
}
