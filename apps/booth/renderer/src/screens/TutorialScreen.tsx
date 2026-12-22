import React, { useEffect } from 'react';
import { useSessionStore } from '../store/sessionStore';

/**
 * The tutorial is skipped in the booth flow: `_enterSession` moves straight on
 * via `continueAfterTutorial`. This screen is only current for the moment the
 * admin's default frame is still loading (or after a restore into this state),
 * so it shows a plain loader instead of the tutorial and makes sure the flow
 * moves on. `TutorialView` is still used by the admin appearance preview.
 */
export const TutorialScreen: React.FC = () => {
  const continueAfterTutorial = useSessionStore((state) => state.continueAfterTutorial);

  useEffect(() => {
    continueAfterTutorial();
  }, [continueAfterTutorial]);

  return (
    <div className="flex h-[calc(100dvh-3rem)] items-center justify-center" aria-busy="true">
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-current border-t-transparent opacity-60" />
    </div>
  );
};
export default TutorialScreen;
