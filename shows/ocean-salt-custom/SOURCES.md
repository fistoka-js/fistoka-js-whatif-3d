# Fact sources (25 Dec 2026)
How read: "page text" = page fetched with curl and the text read; quotes copied from it. "summary" = WebFetch tool summary only.

Pages used:
- [N1] NOAA, Why is the ocean salty, but rivers flowing into it are not? https://oceanservice.noaa.gov/facts/riversnotsalty.html (page text)
- [N2] NOAA, Why is the ocean salty? https://oceanservice.noaa.gov/facts/whysalty.html (page text)
- [W] WHOI, What makes the ocean salty? https://www.whoi.edu/ocean-learning-hub/ocean-facts/what-makes-the-ocean-salty/ (page text)
- [S] H. Swenson, USGS publication Why is the Ocean Salty?, copy at https://ponce.sdsu.edu/usgs_why_is_the_ocean_salty/usgs_why_is_the_ocean_salty.html (page text)
- [V] NOAA, What is a hydrothermal vent? https://oceanservice.noaa.gov/facts/vents.html (page text)
- [E] encyclopedia.com, Ocean Chemical Processes, https://www.encyclopedia.com/science/news-wires-white-papers-and-books/ocean-chemical-processes (page text)

## Claims
- Sea salty, rivers not: [N1] title; "Rain replenishes freshwater in rivers and streams, so they don't taste salty."
- "why you cannot drink the sea": [S] "it is too salty for human consumption."
- "rivers carry a lot of it there": [N2] "Rocks on land are the major source of salts dissolved in seawater." Not all of it: vents and volcanoes add too.
- Rain slightly acidic, wears rock: [N2] "Rainwater that falls on land is slightly acidic, so it erodes rocks."
- Takes salt and minerals: [W] "the acid dissolves tiny bits of salts and minerals"
- Billions of tonnes a year: [N1] "rivers carry an estimated four billion tons of dissolved salts to the ocean annually." No exact number on screen.
- Salt is in the river: [W] "These bodies of water do contain salt."
- Cannot taste it, rain keeps topping up: [W] "When rain falls on a regular basis it keeps these waters from becoming salty." and [N1] above.
- Sea is the end of the line: [N1] "the water in the ocean collects all of the salt and minerals from all of the rivers that flow into it." ("End of the line" is our figure of speech.)
- Sun lifts water, salt stays: [S] "the Sun's heat distills or vaporizes almost pure water from the surface of the sea and leaves the salts behind." ("One easy way out" is our figure of speech.)
- Some of that water rains on land: [S] "falls to Earth as rain. The rain runs off into streams which in turn transport water to the ocean."
- Hot water from the ocean floor adds some: [W] "More salts and minerals are added from seafloor vents."; [N2] "Another source of salts in the ocean is hydrothermal fluids, which come from vents in the seafloor."
- Why not saltier; salt settles probably about as fast: [N1] "About the same tonnage of salt from ocean water probably is deposited as sediment on the ocean bottom" and "the ocean today probably has a balanced salt input and output (and so the ocean is no longer getting saltier)."
- "Some of that salt was once rock on land, washed off by rain": [N2] "major source" line above. "Some", not "a lot" or "all": [E] "most of the chloride (Cl-) and sulfate (SO4 2-) in sea water is believed to have come from volcanic gases".

## Limits
- Not every river reaches the sea (old SOURCES.md, shows/ocean-custom; its page not reopened). The script does not say "every river".
- The early sea: the old SOURCES.md says it may already have been about as salty as today. [N1] and [S] say it was probably only slightly salty. Sources disagree; the script says nothing about it, and the picture must not show a fresh sea turning salty.
- The old SOURCES.md credits the USGS web page (usgs.gov .../why-ocean-salty) with evaporation and new sea-floor minerals. A summary of that page today showed neither, and the page refused a direct fetch (HTTP 403). Not used here.
