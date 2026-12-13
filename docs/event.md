# Measuring a dark lens with Hubble

OGLE-2011-BLG-0462, also known as MOA-2011-BLG-191, is a real microlensing event. A foreground object passed close to the line of sight to a star. Its gravity changed both the total light and the apparent position of the unresolved images. The measurements here belong to that background star. The black-hole camera elsewhere in UMBRA is an illustrative simulation.

On 8 August 2011, the star was about **12.31 times** as bright in Hubble's F814W filter as its fitted baseline. This model places its light centroid only **0.21 milliarcseconds** from where the star would have appeared without lensing. On 9 September 2012 it was just **1.11 times** as bright, while the model displacement had grown to **1.86 milliarcseconds**. That is the largest displacement among the observed dates. The measurements began after peak brightness.

The effect follows from averaging the two lensed images by their brightness. Nearly perfect alignment puts two bright images on opposite sides of the lens. Their position shifts nearly cancel. With a larger separation one image dominates, so the centroid can shift farther even as the magnification fades.

## Reproduce the fit

Run the following from the repository root with Python 3.8 or later. The calculations require only the standard library.

```sh
python3 tools/fit_event.py > data/event.json
```

The input contains 21 pairs of east and north positions and 21 Vega magnitudes from 11 visits in 2011–2022. Hubble observed in two filters at each visit except 29 May 2022, which has only F814W. Each pair carries its reported uncertainties. The positions are relative tangent-plane coordinates in milliarcseconds (mas).

The first model fits independent east and north reference positions and proper motions. The second adds one shared parameter, the angular Einstein radius $\theta_E$. Both include the same approximate annual parallax of the source. Smaller residuals indicate better agreement.

| Measured quantity | Proper motion + parallax | With microlensing |
| --- | ---: | ---: |
| Full fit, diagonal $\chi^2$ | 95.11 | 32.79 |
| Full fit, nominal degrees of freedom | 38 | 37 |
| Full fit, 2D RMS per filter measurement | 0.747 mas | 0.503 mas |
| 2021–2022 2D RMS predicted from 2011–2017 | 1.778 mas | 1.422 mas |
| Same prediction, east component RMS | 1.101 mas | 1.266 mas |
| Same prediction, north component RMS | 1.396 mas | 0.648 mas |

The late-visit comparison fits only 16 measurements from the first eight visits. It then freezes both models and compares their predictions with the five measurements from the last three visits. The overall positional RMS drops about 20%. All the improvement comes from the north component. The east prediction gets worse, and the remaining offsets exceed several quoted measurement errors. This is a retrospective check. The published positions share a cross-epoch calibration, and filters observed on the same visit can have correlated errors.

The early fit yields $\theta_E=5.17$ mas. The full fit yields **5.28 mas** with a formal conditional standard error of 0.67 mas. For comparison, Sahu et al. (2025) give $5.496\pm0.310$ mas in their joint analysis. The two studies share observations. Neither the formal errors nor the change in $\chi^2$ should be interpreted as an independent detection significance. The classification of the lens as a stellar-mass black hole comes from the published research, including evidence beyond these 11 visits.

## Calculations

Sahu et al. (2022) used the first eight Hubble visits and ground photometry. We take the following heliocentric geometry from their Table 5 and fix it before fitting the positions.

| Quantity | Value |
| --- | ---: |
| Epoch of closest approach without annual parallax | HJD 2455765.00 |
| Crossing time $t_E$ | 270.7 days |
| Impact parameter $u_0$ without annual parallax | 0.0422 |
| Lens motion relative to source, north through east | 342.5° |
| Microlens parallax $\pi_E$ | 0.0894 |
| Adopted source distance, their §9.2 | 5.9 kpc |

Let $P$ be the heliocentric Earth position projected onto the east and north tangent axes, in AU. Let $v$ be the unit vector of the source motion relative to the lens, opposite the published lens motion. The source-minus-lens separation in Einstein radii is

$$
u = v (t-t_0)/t_E + u_0 (v_N,-v_E) + \pi_E P.
$$

The centroid displacement and point-source magnification are

$$
\delta = \theta_E \frac{u}{2+|u|^2}, \qquad
A = \frac{|u|^2+2}{|u|\sqrt{|u|^2+4}}.
$$

The model position is the sum of a linear track, source parallax $-P/5.9$ mas and $\delta$. Weighted least squares first removes a line from each measured axis and each displacement template, then solves for one shared scale. Refit the line for each scale when comparing models. Brightness is a separate check. We fit one baseline per band using the weighted mean of $m+2.5\log_{10} A$ and assume no blending in Hubble's resolved photometry. The event timing, parallax, impact parameter and timescale are held fixed because the Hubble sampling alone does not constrain the peak.

The ephemeris uses the [US Naval Observatory approximate solar coordinates](https://aa.usno.navy.mil/faq/sun_approx), treating the listed HJD as JD for the Earth projection. It omits the telescope's orbit, detailed reference-frame corrections, parameter covariances and systematics from source crowding. Assuming zero net source parallax instead changes the full radius from 5.282 to 5.293 mas. The two-dimensional RMS averages squared radial deviations over filter measurements with equal weight. The fit itself uses inverse variance per coordinate.

## Sources and reuse

The journal articles below are published under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) under the [AAS licensing policy](https://journals.aas.org/faq-accessible/). Copyright remains with the respective authors. UMBRA reorganizes the measurements by date and filter, adds observation times, and computes its own model and residuals.

- Casey Y. Lam and Jessica R. Lu (2023), [*A Reanalysis of the Isolated Black Hole Candidate OGLE-2011-BLG-0462/MOA-2011-BLG-191*](https://doi.org/10.3847/1538-4357/aced4a), The Astrophysical Journal 955, 116. [Table 3](https://arxiv.org/pdf/2308.03302#page=7) supplies Hubble WFC3 positions, magnitudes and uncertainties.
- Kailash C. Sahu et al. (2022), [*An Isolated Stellar-mass Black Hole Detected through Astrometric Microlensing*](https://doi.org/10.3847/1538-4357/ac739e), The Astrophysical Journal 933, 83. Tables 1 and 5 and §9.2 supply coordinates, event geometry and the adopted source distance.
- Kailash C. Sahu et al. (2025), [*OGLE-2011-BLG-0462: An Isolated Stellar-mass Black Hole Confirmed Using New HST Astrometry and Updated Photometry*](https://doi.org/10.3847/1538-4357/adbe6e), The Astrophysical Journal 983, 104. Table 1 supplies HJD to 0.1 day, and Table 2 gives the comparison radius. [Hubble observations at MAST](https://doi.org/10.17909/v97n-kh49).
