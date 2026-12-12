'use client';

import PortalProfileView from '../../../../components/PortalProfileView';

export default function ProfilePage() {
  return (
    <PortalProfileView
      passwordEndpoint="/auth/change-password"
      minPasswordLength={8}
      useHrEmailEndpoint={true}
      showPasswordPlaceholders={true}
      autoClearMessages={true}
    />
  );
}
