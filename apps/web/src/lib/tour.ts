import { driver, type DriveStep } from 'driver.js';

type TourStep = DriveStep & { tab?: string };

const STEPS: TourStep[] = [
  {
    tab: 'plan',
    popover: {
      title: 'Welcome to Survey Planner',
      description:
        'Plan drone surveys on a map that keeps working without internet. This short tour shows you how.',
    },
  },
  {
    tab: 'plan',
    element: '[data-tour="add-point"]',
    popover: {
      title: '1. Add a point',
      description:
        'Enter a name and choose a category. Click “Pick point on map”, click the map, then “Save point”.',
    },
  },
  {
    tab: 'plan',
    element: '[data-tour="draw"]',
    popover: {
      title: '2. Draw zones and flight paths',
      description:
        'Choose what to draw, then click the map to place each corner. Click “Finish”, enter a name and save.',
    },
  },
  {
    tab: 'data',
    element: '[data-tour="panel"]',
    popover: {
      title: '3. See everything you saved',
      description:
        'Click an item to find it on the map. A flight path shows a warning if it passes within 300 m of a no-fly point.',
    },
  },
  {
    tab: 'nearby',
    element: '[data-tour="nearby"]',
    popover: {
      title: '4. Find what is nearby',
      description:
        'Pick a centre on the map or use your location. Results are listed nearest first and update when you change the radius.',
    },
  },
  {
    tab: 'plan',
    element: '.leaflet-control-layers',
    popover: {
      title: '5. Choose what the map shows',
      description:
        'Turn points, zones and flight paths on or off. Keep “Offline map” selected when you work without internet.',
    },
  },
  {
    tab: 'plan',
    element: '[data-tour="status"]',
    popover: {
      title: '6. Work offline',
      description:
        'Open the app once with internet first. Anything you add offline is marked “Pending sync” and is sent when you reconnect.',
    },
  },
  {
    tab: 'plan',
    element: '[data-tour="panel-actions"]',
    popover: {
      title: 'You are ready',
      description: '“Hide” gives the map more room. Click “Guide” to see this tour again.',
    },
  },
];

export function startTour(showTab: (tab: string) => void) {
  const open = (index: number) => {
    const tab = STEPS[index]?.tab;
    if (tab) showTab(tab);
  };

  const tour = driver({
    steps: STEPS,
    showProgress: true,
    progressText: '{{current}} of {{total}}',
    nextBtnText: 'Next',
    prevBtnText: 'Back',
    doneBtnText: 'Done',
    popoverClass: 'planner-tour',
    stageRadius: 8,
    stagePadding: 6,
    disableActiveInteraction: true,
    onNextClick: (_element, _step, { driver: current, index = 0 }) => {
      open(index + 1);
      current.moveNext();
    },
    onPrevClick: (_element, _step, { driver: current, index = 0 }) => {
      open(index - 1);
      current.movePrevious();
    },
  });

  open(0);
  tour.drive();
  return tour;
}
