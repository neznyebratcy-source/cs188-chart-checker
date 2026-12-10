# Editing the project website

The website is `docs/index.html`. GitHub Pages republishes it a minute or two after every push to `main`:
<https://ucla-cs188-fall26.github.io/blindata/>

You can edit it on github.com: open `docs/index.html`, press the pencil, change the text, and commit to `main`.

## Where things still need content

Search the file for `TODO`. Each one marks a spot to fill:

| Section | What to add |
| --- | --- |
| User research | Real quotes from Jonathan Godfrey and Avery, in the same `<blockquote>` format as Brandon's |
| Sketches and storyboards | Photos of sketches, storyboards and the paper prototype |
| Parallel prototypes | A picture of version iii (data first) |
| Usability test findings | Findings from the second walkthrough with Brandon (December 9) |

## Adding a photo

1. Upload the photo to `docs/images/` (on github.com: open the folder, **Add file → Upload files**). Use a short name without spaces, for example `sketch-1.jpg`.
2. In `docs/index.html`, replace a placeholder line such as

   ```html
   <div class="todo">Sketches: photos coming</div>
   ```

   with

   ```html
   <figure>
     <img src="images/sketch-1.jpg" alt="Describe what the photo shows, for screen-reader users.">
     <figcaption>One short caption.</figcaption>
   </figure>
   ```

Every image needs real `alt` text: the site is for blind readers.

## Adding a quote

```html
<blockquote>
  <p>"The quote, word for word."</p>
  <footer>Name, how we talked to them</footer>
</blockquote>
```
