# Roast Timer

Plans a roast dinner around your ovens, then walks you through it step by step. It runs in a phone browser, works offline after the first visit, and stores everything on the device.

## Run it

```sh
npm install
npm run dev      # local development
npm test         # planner and cooking-session tests
npm run build    # production build in dist/
```

## Put it on GitHub Pages

1. Push this folder to a GitHub repository, on a branch called `main`.
2. In the repository, go to Settings > Pages and set Source to **GitHub Actions**.
3. Push again, or run the "Deploy to GitHub Pages" workflow from the Actions tab.

Any repository name works. On your phone, open the site and choose "Add to Home Screen".

## Saving and printing

Meals can be saved by name on the device, or to a `.json` file that can be imported on another one. **Print plan** on the Plan screen prints the food list, oven timeline and a tick list of steps.

## How the planner works

- An oven never goes over 100% full and holds one temperature at a time. Temperatures convert between fan and conventional (20°C apart).
- It first plans with your exact temperatures. It changes them, within each item's limit, only if that plan doesn't fit or if it saves an oven temperature change. Every change shows a warning.
- If there still isn't room, food finishes early and is kept warm. Anything that can't fit is listed with the reason.
- Prep and hob steps are worked backwards from when they're needed, avoiding two hands-on jobs at once where possible.

The planner is in `src/lib/planner.ts`, changes made while cooking are in `src/lib/session.ts`, and default foods and their sources are in `src/lib/presets.ts`.

## Limits

- The alarm needs the app open with the screen on. It can't reliably alert a locked phone.
- Cooking times are estimates. Use a meat thermometer.
