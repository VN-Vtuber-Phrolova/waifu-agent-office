# Living office

Spec: [living-office-time-and-seats](../specs/living-office-time-and-seats.md). Coordinates are scene units (800 x 560).

## Signs (implemented)

```
north wall ------------------------------------------------
[SHIP IT ]     [      SPRINT     0]
[everyday]     [TODO |DOING |DONE ]
               [     |      |     ]          REVIEW
       PM                       Arch      QA        Research
     [desk]     PLANNING       [desk]   [desk]       [desk]
```

- `PLANNING` sits in the gap between the PM and Arch desks, not on the sprint board.
- `MEETING` sits between the windows and the rug, not behind a window.
- Board and poster text scale up to 1.35x and 1.5x. Those are the largest sizes that fit.

## Calendar

```
north wall:  [art]  (o)  [  MON  ]  (o)  [art]     (clock)
                         [28 DEC ]
(o) = holiday ornament, only around Tet, Mid-Autumn and Christmas

+--------------------------------+
| December 2026            <  >  x|
| Mo  Tu  We  Th  Fr  Sa  Su      |
|      1   2   3   4   5   6      |
|     23  24  25  26  27  28      |  small number: lunar day
| ...                             |
| 25 Christmas                    |
+--------------------------------+
```

The wall calendar is 34 x 21 units, centered at x 342. The card uses the postcard's pop-up style.

## Sky

Day, sunset, night and dawn blend into each other. At night the page gets stars and dark clouds.

## Seats (proposed)

```
arrive:  entrance -> door -> free desk -> sit
leave:   stand up -> sofa (about 60 seconds) -> door -> entrance -> gone
order:   7 desks, 6 meeting chairs, sofa seats, hallway
```

The coding sprite already includes its own seat, so the gray desk chair is hidden while that desk is in use.
