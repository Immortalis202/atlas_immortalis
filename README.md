# Tool Atlas

A static collection of HTML, CSS, and JavaScript applets. Open `public/index.html` to preview the collection locally. For applets that use JavaScript modules or fetch local data, serve the folder over HTTP with `python -m http.server 8000 --directory public`.

## Add an applet

1. Put the applet and its assets in `public/tools/your-applet/`. Preserve the layout of its asset folders and use relative paths.
2. Name its entry page `index.html`.
3. Add an entry like the Curvature card in `public/index.html`, with links to `./tools/your-applet/index.html`.
4. An applet can link back to the collection with `../../index.html`.

Each applet can keep its own HTML, CSS, and JavaScript. Keep filenames, paths, and browser storage keys unique to that applet. Curvature saves work in browser storage, so its local-file saves and hosted saves belong to different locations.

## Deploy to Vercel

Put this folder's contents at the root of a Git repository and import it in Vercel. Use the **Other** framework preset with a blank build command. The included `vercel.json` tells Vercel to serve `public`.

Share the production URL for the collection or a direct link to an individual applet. Once Git is connected, pushes to the production branch update the same production URL. [Vercel Git deployment guide](https://vercel.com/docs/git)
