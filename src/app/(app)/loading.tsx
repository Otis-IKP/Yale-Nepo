import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-3 px-5 pt-8 lg:px-14 lg:pt-12" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-11 w-2/3 rounded-xl" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-20 w-full" />
    </div>
  );
}
