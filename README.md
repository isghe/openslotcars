# OpenSlotCars

A slot car racing simulator that runs in your browser, with seven circuits, sliding cars and lap timing.

![A yellow slot car sliding through a curve and leaving tire marks](docs/screenshot.png)

<a href="https://isghe.github.io/openslotcars/" target="_blank" rel="noopener noreferrer">https://isghe.github.io/openslotcars/</a>

Hold `Space`, `Arrow Up` or the **Throttle** button to accelerate; release to brake.
Press `P` or `Esc` to pause, `R` to restart. Choose a track from the **Circuit** menu.
Lap and sector times are saved in your browser for each circuit. **Restart**
keeps them; **Reset…** clears the current circuit's saved times and lap
telemetry after confirmation.

**Lap telemetry**, under the controls, lists the 10 fastest and the latest 10
clean laps (no exit, no stop). Choose one to see its speed, throttle and gap
along the track against the fastest. **Open in a new window** shows the same
apart from the game.

![OpenSlotCars GUI after seven completed laps, showing the lap numbers for the best sector records, colored sector indicators, and the car accelerating almost straight out of the curve with bright red tire marks behind it and the throttle held down](docs/screenshot-gui.png)

## Run locally

Requires Node.js 20 or later. No dependencies to install.

```sh
npm start
```

Open <http://127.0.0.1:8080/>.

## Documentation

- [Circuits](docs/CIRCUITS.md): layouts, screenshots and lap lengths.
- [Technical details](TECHNICAL_DETAILS.md): controls, timing, lap telemetry, display options, setup, tests and architecture.

## License

[MIT](LICENSE).
