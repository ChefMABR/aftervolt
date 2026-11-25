# 09 Power and utilities

**Start in M3. Depends on 02 and 08, with production integration from 06.** Represent generators, consumers, cables and connections as typed nodes with stable IDs. Rebuild affected connected components when infrastructure changes. Per component, compute supply, requested load and available allocation each update.

Declare watts as rate and watt-seconds as stored energy. Work progress scales by allocated power fraction above machine minimum, and falls to zero below it. Begin with the [starter fuel generator and grow-light chain](25-industrial-progression.md) and a clear priority order. Use fair sharing within a priority class. Apply restart delay or distinct stop/start thresholds where machines would otherwise flicker. Batteries can follow in M4 with charge/discharge limits, efficiencies and capacity bounds.

Expose generator output, component demand, insufficient supply, disconnected consumers and reserve runway separately. Show an overlay with connection and load state. Grid shortfalls can generate agent work proposals for repairs or capacity. Add water or heat later as separate resource types justified by their own mechanics.

**Accept when** generators and consumers connect through actual topology, ration-critical equipment can receive priority, a demand spike reduces work by the allocated fraction, and supply recovery resumes production predictably.

