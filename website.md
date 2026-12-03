# Website Interaction Ideas #
    - character walking down a path as the user scrolls down the page
    - on each side of the path, we will have small plazas that shows our visualizations and explanations
    - the character walks to each plaza as it passes them

## The character has a role (storytelling + personalization)
    - the walker is someone about to open a restaurant, scouting a storefront
        - ties the walk to our question: is a rival next door bad for business?
    - trailhead (hook): "You have your savings and a recipe. Would you open next to a rival?"
        - reader picks a cuisine; the walker's apron/sign changes to match
        - every plaza after that highlights the reader's cuisine

## Path layout (and-but-therefore)
    - AND, Plaza 1 (draw your guess): naive data agrees with the reader that rivals hurt survival
    - BUT, the ghost turn: the path bends, the street darkens, ghost storefronts fade in on both sides
        - the scenery shows the data problem before the chart does (surprise moment)
        - "remove the ghosts" toggle: the 19 pt penalty line morphs into the ~2 pt line
    - (optional) map plaza: restaurants and ghost rivals on a map with a timeline (see Visualization below)
    - THEREFORE, Plaza 2 (would you sign the lease?): the walker signs leases, score follows them down the path
    - end plaza (takeaway): the reader's own drawn guess from Plaza 1 next to the corrected line
        - "you guessed X; the real penalty is about 2 points, not 19"

## Plaza behavior
    - walker stops and turns toward a plaza when it reaches it; the chart animates in then, not mid-scroll
    - full-screen button on each plaza
        - move the same chart node into a modal (or Fullscreen API), redraw with ResizeObserver
        - keeps the reader's guess / selection / game state; Esc closes
    - mini-map of the path in a corner: shows progress, click a plaza to jump to it
    - charts must be readable at normal size on a laptop (rubric checks the default view, not full-screen)

## How to build the walk (D3)
    - one sticky full-height SVG with a winding <path>
    - on scroll: place walker at path.getPointAtLength(progress * totalLength)
        - flip the sprite based on direction of travel; walk frames with CSS steps()
    - plazas alternate left/right; IntersectionObserver (or scrollama) for dwell zones where the walker pauses
    - avoid: taking over scrolling; ignoring prefers-reduced-motion



# Visualization
    - add a geographical map representing each stores and an interactable timeline to present their progression
    - one color code everywhere: blue = open, orange ring = ghost (charts, map, and path scenery)
    - show uncertainty for small bins (bands or faded points) instead of hiding it
    - annotation callouts on the charts, e.g. "19 pts -> 2 pts"

# Write up
    - list the reasonings of choosing the visualization
    - build a story telling
        - aka each visualization builds on top of each other and gives context

# Video (2 min max)
    - hook: the lease question
    - motivation: a naive rival count says a rival nearby costs 13 points of survival, but 44% of those "rivals" are ghosts;
      our page lets the reader find that out themselves instead of being told
    - explanation: record the walk-through; call out the ghost toggle (most surprising)
      and the walking path + full-screen (hardest to build)
    - end on the takeaway: a real rival costs about 4 points once ghosts are removed (not 13);
      a storefront where a restaurant already failed costs about 12, so check the address's history
