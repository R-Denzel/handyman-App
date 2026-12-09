import { Suspense } from 'react';
import { LoadingScreen } from '@/components/ui/Screen';
import HandymanJobDetail from './JobDetail';

// The job id is a query parameter (/handyman/job?id=...) rather than a path segment so the
// app can be exported as static files for the iOS and Android builds (see MOBILE.md).
export default function Page() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <HandymanJobDetail />
    </Suspense>
  );
}
