/** Geometry-based study hypotheses; not recorded GRID telemetry or guaranteed braking instructions. */
export interface TurnGuide { entry: string; apex: string; exit: string; gain: string; sourceIds?: string[]; }
export const TURN_GUIDES: Record<string, Record<'forward' | 'reverse', Record<string, TurnGuide>>> = {
  "indy-sport-historic": {
    "forward": {
      "T1": {
        "entry": "Approach from the main straight with a braking plan that includes the much tighter T2.",
        "apex": "Use the long left to rotate progressively; rushing to the inside can crowd the T2 approach.",
        "exit": "Keep enough control of your lateral position to enter the right at T2.",
        "gain": "Compare the whole T1–4 sequence. A higher T1 minimum speed can lose more time at T2.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T2": {
        "entry": "Arrive from T1 under control; the direction change also changes which tires carry the cornering load.",
        "apex": "Let the tight right rotate the car before demanding strong acceleration.",
        "exit": "Prepare for the second right at T3 instead of treating T2 as an isolated corner.",
        "gain": "Remove a correction or throttle interruption between T2 and T3 before chasing a later braking point.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T3": {
        "entry": "The run from T2 is short, so use only the acceleration you can carry into the next change of direction.",
        "apex": "Keep the right-hand arc compact enough to make the immediate left at T4 achievable.",
        "exit": "Release right steering smoothly and place the car for T4.",
        "gain": "Judge changes at the exit of T4; a wide, fast-looking T3 can spoil the more valuable final exit.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T4": {
        "entry": "Enter from T3 with the car settled enough to change from right steering to left.",
        "apex": "Test a later left apex that lets you reduce steering while accelerating.",
        "exit": "Feed in power as the path opens toward the broad T5 arc.",
        "gain": "This is the exit-priority corner of the Snake Pit; compare speed reached before T5 and braking for T6.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T5": {
        "entry": "Carry the acceleration from T4 into this broad left without adding unnecessary steering.",
        "apex": "Use a smooth, large-radius arc; a tighter line increases the lateral demand at the same speed.",
        "exit": "Look ahead to the tighter left at T6 and choose where braking can begin with a stable car.",
        "gain": "Compare the full T4–6 run. Maximum T5 speed is useful only if the T6 braking phase remains controlled.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T6": {
        "entry": "Reduce speed after the fast outer arc; this starts a closely connected T6–9 sequence.",
        "apex": "Rotate through the tighter left while preserving space to change direction at T7.",
        "exit": "Avoid running so wide that the right kink at T7 becomes a separate emergency maneuver.",
        "gain": "Gain comes from a clean sequence, not simply using every meter of T6 exit width.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T7": {
        "entry": "Arrive from the left at T6 ready to transfer load to the other side.",
        "apex": "Use the original sharp right kink as a positioning bend for T8.",
        "exit": "Set up the following left promptly; a large right-hand exit arc can block it.",
        "gain": "Try reducing exit width here and inspect whether T8 needs less braking or steering correction.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T8": {
        "entry": "Approach with the T9 right-hander and its long straight already in mind.",
        "apex": "Balance the left apex against the lateral position needed for T9.",
        "exit": "Keep the final right accessible rather than drifting to a position that forces a tight entry.",
        "gain": "Sacrifice a little T8 speed if it gives a more open and earlier accelerating T9.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T9": {
        "entry": "Use the T8 exit to create a stable approach to the final right.",
        "apex": "Test an apex that lets you begin unwinding steering before strong acceleration.",
        "exit": "Build speed onto the Hulman straight, using available exit width progressively.",
        "gain": "Measure at the far end of the straight: this is where small exit-speed differences have time to accumulate.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T10": {
        "entry": "Brake after the Hulman straight, allowing for the tight left and the immediate right loop at T11.",
        "apex": "A compact rotation can help, but an excessively slow apex gives away momentum before T11.",
        "exit": "Choose a position from which the T11 right can be taken in one continuous action.",
        "gain": "Evaluate T10 and T11 together. A dramatic late stop at T10 is poor value if it ruins T11.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T11": {
        "entry": "Arrive from the curling left with a deliberate transition into the right.",
        "apex": "Compare a rounded line with a later rotation that opens the diagonal exit.",
        "exit": "Unwind steering into the diagonal run toward T12.",
        "gain": "This is the useful exit of the central double loop; compare acceleration along the diagonal.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T12": {
        "entry": "Approach from the diagonal, with T13 imposing a second speed constraint shortly afterward.",
        "apex": "Use a flowing left arc; do not force a late apex merely because it is often useful elsewhere.",
        "exit": "Leave room and time to prepare the tighter left at T13.",
        "gain": "Retain momentum through the connection while avoiding acceleration that must immediately be removed.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T13": {
        "entry": "Reduce speed for the tighter left at the north end.",
        "apex": "Choose an apex that opens the following flowing left at T14 without excessive exit correction.",
        "exit": "Accelerate only as much as the next arc and the final T15–16 pair allow.",
        "gain": "Look at sector time through T16, not only the minimum speed in this bend.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T14": {
        "entry": "Enter the broad left with a clear braking and positioning plan for the right at T15.",
        "apex": "A smooth arc preserves speed and keeps the car predictable as the radius changes.",
        "exit": "Prepare the transition to T15 before reaching the last available road width.",
        "gain": "Try a modest speed or width compromise that makes the final right–left pair easier to execute.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T15": {
        "entry": "Slow and position the car for this right with the final left already in view.",
        "apex": "Treat the right as the setup corner; a perfect isolated apex is secondary to T16 access.",
        "exit": "Stay able to turn left without a second corrective input.",
        "gain": "Compare changes through the main-straight acceleration zone, because T16 is the more valuable exit.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T16": {
        "entry": "Use T15 to enter the final left from a position that leaves room to unwind.",
        "apex": "Test a slightly later apex against the baseline, keeping enough rotation for a straightening exit.",
        "exit": "Progressively add throttle onto the main straight as lateral demand falls.",
        "gain": "Exit speed has a long payoff here. Avoid wheelspin or a correction that delays full acceleration.",
        "sourceIds": [
          "bike-trace"
        ]
      }
    },
    "reverse": {
      "T16": {
        "entry": "This is now a right at the end of the main straight, reached at much higher approach speed.",
        "apex": "Brake for the tight final-corner geometry and the left at physical T15 immediately afterward.",
        "exit": "Limit the exit width if it would force a poor line into T15.",
        "gain": "Replace the forward-direction acceleration plan with a braking-and-positioning plan through T16–15.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T15": {
        "entry": "Arrive from T16 ready to change from right to left steering.",
        "apex": "Use the left to place the car for the broader right sweep at physical T14.",
        "exit": "Unwind enough to carry momentum into T14, while checking the later T13 constraint.",
        "gain": "Improve the transition and compare the run to T13; the best line can differ from the forward setup role.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T14": {
        "entry": "Approach from the tight T15 left into a broader right arc.",
        "apex": "Keep steering and throttle changes smooth; the next physical corner, T13, is tighter.",
        "exit": "Start the speed adjustment for T13 before the available radius or road width is exhausted.",
        "gain": "Avoid a brief speed gain that requires abrupt braking while heavily loaded in the right-hand arc.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T13": {
        "entry": "Brake for this right after the flowing T14 section.",
        "apex": "Choose a rotation that leaves a clean connection to the right at T12.",
        "exit": "Carry useful speed toward T12 without running to an edge that makes its entry awkward.",
        "gain": "Compare T13 and T12 as a pair, especially the acceleration onto the diagonal after T12.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T12": {
        "entry": "Approach from T13 with a plan for the diagonal run that now follows this right.",
        "apex": "Test a later apex if it lets the car straighten earlier onto that run.",
        "exit": "Build speed down the diagonal, remembering that physical T11 is the next braking demand.",
        "gain": "This corner gains exit importance in reverse; judge the result at the approach to T11.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T11": {
        "entry": "Brake at the end of the diagonal into a left hairpin, followed by the right at physical T10.",
        "apex": "Use enough rotation to connect the two loops without forcing a very narrow T10 entry.",
        "exit": "Prepare the right-hander instead of using all available left-hairpin exit width.",
        "gain": "A slightly slower T11 can produce a faster T10 exit and a much longer straight-line payoff.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T10": {
        "entry": "Arrive from T11 positioned for the right that now leads onto the Hulman straight.",
        "apex": "Test a later right apex or more deliberate rotation to reduce steering at throttle pickup.",
        "exit": "Accelerate onto the straight, applying power in proportion to the remaining cornering demand.",
        "gain": "The straight-priority corner moves from physical T9 in forward running to physical T10 in reverse.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T9": {
        "entry": "Brake after the reversed Hulman straight into a left, with T8 and T7 still close behind.",
        "apex": "Use a controlled left apex that preserves the next right-hand entry.",
        "exit": "Avoid a full-width exit if it closes the route into T8.",
        "gain": "The forward exit corner is now a braking-and-setup corner; compare the entire T9–6 complex.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T8": {
        "entry": "Approach from T9 with the quick right-to-left transition into T7 in view.",
        "apex": "A compact right arc can make the following left less abrupt.",
        "exit": "Keep the car positioned to reach T7 without an extra steering correction.",
        "gain": "Trade isolated apex speed for a smoother sequence when the following corner becomes the bottleneck.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T7": {
        "entry": "Use the T8 exit to enter this sharp left without a rushed load transfer.",
        "apex": "Turn enough to create space for the right at physical T6.",
        "exit": "Prepare that right early; it is now the gateway to the long outer arc.",
        "gain": "Try sacrificing some T7 exit width if it opens T6 and improves acceleration through T5.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T6": {
        "entry": "Enter the right from the linked infield sequence with the broad outer section ahead.",
        "apex": "Test an exit-oriented apex that allows the steering to unwind into T5.",
        "exit": "Accelerate through the widening route while watching the later Snake Pit braking point.",
        "gain": "This bend gains exit priority in reverse. Compare the entire run from T6 to the T4 braking zone.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T5": {
        "entry": "Build speed from T6 into the broad right around the southern outer section.",
        "apex": "Use a large, smooth arc rather than adding abrupt steering as speed rises.",
        "exit": "Plan braking for the much tighter physical T4 before committing all grip to cornering.",
        "gain": "The high-speed arc now approaches a different tight entry; forward throttle landmarks do not transfer.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T4": {
        "entry": "Brake from the outer section into a tight right, followed immediately by the left at T3.",
        "apex": "Keep the right-hand path compact enough to make the following reversal.",
        "exit": "Prioritize a controllable transition into T3 over a wide exit.",
        "gain": "Compare T4–1 as one braking-to-acceleration sequence; the final straight exit now sits at T1.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T3": {
        "entry": "Approach directly from T4 and change from right steering to left.",
        "apex": "Use the left to prepare the second left at T2 rather than demanding maximum exit width.",
        "exit": "Settle the car for the tighter rotation at T2.",
        "gain": "Avoid an unnecessary throttle surge between these close bends if it only adds another braking event.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T2": {
        "entry": "Arrive from T3 with enough speed removed to rotate through the tight left.",
        "apex": "Aim to finish the rotation in a position that opens the broad right at T1.",
        "exit": "Begin accelerating only as the T1 entry becomes clear and steering demand can reduce.",
        "gain": "A tidy T2 exit can turn T1 into a more continuous acceleration phase toward the main straight.",
        "sourceIds": [
          "bike-trace"
        ]
      },
      "T1": {
        "entry": "Approach from the Snake Pit instead of the main straight; the corner now leads onto that straight.",
        "apex": "Use the broad right to unwind the car progressively, avoiding an early apex that forces a second turn.",
        "exit": "Build throttle as the road straightens and use exit width deliberately.",
        "gain": "This is now the main-straight exit corner. Compare speed beyond start/finish, not the entry-speed number.",
        "sourceIds": [
          "bike-trace"
        ]
      }
    }
  },
  "indy-gp-historic": {
    "forward": {
      "T1": {
        "entry": "Brake after the long main straight, accounting for the left at T2 immediately after the right.",
        "apex": "A controlled right apex should leave the car able to change direction cleanly.",
        "exit": "Do not insist on a full-width exit if it makes T2 too tight.",
        "gain": "Optimize the T1–2 combination; braking later is useful only if the second corner remains accessible.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T2": {
        "entry": "Approach from T1 with the right-to-left load transfer already planned.",
        "apex": "Rotate through the left without excessive speed loss at the transition.",
        "exit": "Open the car toward the flowing T3 right.",
        "gain": "Improve the release from the combination and compare speed carried toward the T4 braking area.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T3": {
        "entry": "Carry momentum from T2 through the northern right sweep.",
        "apex": "Use a broad, smooth arc and avoid abrupt throttle changes while the car is laterally loaded.",
        "exit": "Position and slow for the tighter right at T4.",
        "gain": "A small T3 compromise may allow more stable braking and a better T4 line.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T4": {
        "entry": "Reduce speed for the tighter northern right after the faster T3 approach.",
        "apex": "Choose enough rotation to avoid running out of exit road before T5.",
        "exit": "Accelerate toward T5 with room to follow its right-hand arc.",
        "gain": "Compare the full T4–5 connection; overshooting T4 often creates a second lift or steering correction.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T5": {
        "entry": "Enter from T4 with the diagonal run and the left loop at T6 ahead.",
        "apex": "Use the right arc to straighten the exit onto the diagonal.",
        "exit": "Build speed while reserving a clear braking zone before T6.",
        "gain": "A clean release onto the diagonal can matter more than a small increase in T5 apex speed.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T6": {
        "entry": "Brake into the long left with the tight right at T7 already in the plan.",
        "apex": "Use the left to rotate and position, comparing a rounded path with a more deliberate late rotation.",
        "exit": "Keep the T7 entry open instead of maximizing T6 exit width.",
        "gain": "Evaluate both loops and the following straight; T7 has the larger exit-speed payoff.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T7": {
        "entry": "Arrive from T6 positioned for the right that opens onto the Hulman straight.",
        "apex": "Test a later apex that reduces steering at meaningful throttle pickup.",
        "exit": "Accelerate progressively as the path straightens onto the long straight.",
        "gain": "Judge the change at the far end of the Hulman straight, where an exit-speed difference accumulates.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T8": {
        "entry": "Brake after the Hulman straight into the left and anticipate the right at T9.",
        "apex": "Keep enough flexibility in the left-hand line to make the immediate right.",
        "exit": "Prepare T9 without an extra correction or unnecessary full-width exit.",
        "gain": "Compare the connected T8–11 sector, not only the braking point at the end of the straight.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T9": {
        "entry": "Approach from T8 with the following left at T10 in view.",
        "apex": "Use the right as a positioning bend within the sequence.",
        "exit": "Transition toward T10 early enough to avoid a rushed reversal.",
        "gain": "Try a narrower exit and inspect whether it reduces steering demand in the next two corners.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T10": {
        "entry": "Enter the left with the tighter right at T11 and its long acceleration zone ahead.",
        "apex": "Balance the apex against the lateral position needed to turn right next.",
        "exit": "Open the T11 entry rather than carrying speed into a bad position.",
        "gain": "A small sacrifice here can make the more valuable T11 exit easier to accelerate from.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T11": {
        "entry": "Arrive from T10 with sufficient speed removed to turn right cleanly.",
        "apex": "Test an apex that lets the radius open into the outer section.",
        "exit": "Accelerate through T12 and toward T13 as grip and steering demand permit.",
        "gain": "This is the last tight turn before a long fast section; assess speed gained through the entire outer run.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T12": {
        "entry": "Carry acceleration from T11 into the sweeping right around the oval section.",
        "apex": "Keep the line smooth; unnecessary steering tightens the effective radius.",
        "exit": "Prepare a continuous path into the next broad right at T13.",
        "gain": "Compare momentum through the whole T11–13 run; avoid a short gain that creates a later lift.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T13": {
        "entry": "Enter the original oval Turn 1 as a clockwise right, approaching from the short chute.",
        "apex": "Use a smooth path through the banking, recognizing that this study model does not simulate the bank.",
        "exit": "Unwind onto the main straight and minimize corrections that delay acceleration.",
        "gain": "The straight payoff is long, but absolute predicted speed here is limited by the missing bank geometry.",
        "sourceIds": [
          "gp-trace"
        ]
      }
    },
    "reverse": {
      "T13": {
        "entry": "The first major bend after the reversed main straight is now a high-speed left through oval Turn 1.",
        "apex": "Use a smooth arc and account for the tight infield turn that arrives after the outer section.",
        "exit": "Prepare the left at T12 and the later T11 braking demand.",
        "gain": "Forward throttle assumptions do not transfer automatically; the model also omits real oval banking.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T12": {
        "entry": "Approach from T13 through the outer section with the tighter left at T11 ahead.",
        "apex": "Maintain a stable left arc rather than adding an abrupt speed correction at maximum lateral load.",
        "exit": "Arrange the braking and track position needed for the T11 infield entry.",
        "gain": "Compare the entire outer-to-infield transition; carrying more speed is useful only if T11 stays controlled.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T11": {
        "entry": "Brake after the fast outer run into a tighter left.",
        "apex": "Choose a left apex that leaves room to change to the right at T10.",
        "exit": "Limit exit width if it would make the immediate right too narrow.",
        "gain": "The forward acceleration gateway becomes a braking-and-setup corner in reverse.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T10": {
        "entry": "Approach from T11 with the next left at T9 already in view.",
        "apex": "Use the right as a linking bend rather than trying to maximize isolated apex speed.",
        "exit": "Place the car for a smooth change into T9.",
        "gain": "Reduce one correction through the sequence before chasing a small increase in entry speed.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T9": {
        "entry": "Arrive from the right at T10 and prepare to go left, then right again at T8.",
        "apex": "Keep the left-hand arc compact enough to preserve T8 entry room.",
        "exit": "Set up T8 as the final corner before the long straight.",
        "gain": "A slight T9 compromise can pay back throughout the reversed Hulman straight.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T8": {
        "entry": "Use T9 to approach this right from a position that opens the exit.",
        "apex": "Test a later right apex with earlier steering unwind.",
        "exit": "Build speed onto the reversed Hulman straight as the available tire grip permits.",
        "gain": "The straight-exit priority moves from physical T7 to physical T8.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T7": {
        "entry": "Brake after the reversed Hulman straight into a tight left, followed by the right loop at T6.",
        "apex": "Rotate sufficiently for the T6 connection rather than treating the bend in isolation.",
        "exit": "Keep the next right accessible and avoid an overshoot that forces a second slow phase.",
        "gain": "Compare both loops and the diagonal exit after T6.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T6": {
        "entry": "Arrive from T7 with a planned transition into the long right.",
        "apex": "Test a line that finishes the rotation as the diagonal exit opens.",
        "exit": "Accelerate down the diagonal toward T5 while unwinding steering.",
        "gain": "This loop gains exit priority in reverse; compare the speed reached before T5.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T5": {
        "entry": "Approach along the diagonal into a left, followed by another left at T4.",
        "apex": "Use a flowing arc that preserves a workable T4 approach.",
        "exit": "Adjust speed for T4 without a needless acceleration burst between the bends.",
        "gain": "Look at the paired section time; a faster T5 exit can be wasted if it forces extra braking.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T4": {
        "entry": "Brake for this tighter left before the flowing left at T3.",
        "apex": "Choose an apex that allows progressive acceleration into the next arc.",
        "exit": "Carry useful momentum toward T3 while keeping the later T2 right in mind.",
        "gain": "Compare the run through T3 and the approach to T2, not just T4 minimum speed.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T3": {
        "entry": "Enter the broad left from T4 with a clear plan for the tighter right at T2.",
        "apex": "Keep steering smooth and avoid using all available grip for a speed that cannot be carried forward.",
        "exit": "Set up the T2 right before reaching the final road edge.",
        "gain": "A measured compromise here can improve the T2–1 sequence and the main-straight exit.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T2": {
        "entry": "Slow for the right from T3 and plan the immediate left at T1.",
        "apex": "Use the right as the setup corner for the final left.",
        "exit": "Keep enough lateral freedom to enter T1 from an open line.",
        "gain": "Optimize the pair by measuring beyond T1, where the long straight amplifies exit quality.",
        "sourceIds": [
          "gp-trace"
        ]
      },
      "T1": {
        "entry": "Approach from T2 into the left that now releases onto the main straight.",
        "apex": "Test a later apex that permits earlier steering unwind and controlled power application.",
        "exit": "Build speed along the main straight without a final corrective steering input.",
        "gain": "Physical T1 changes from a braking corner to a major exit-priority corner.",
        "sourceIds": [
          "gp-trace"
        ]
      }
    }
  },
  "indy-scca-runoffs": {
    "forward": {
      "T1": {
        "entry": "Brake after the long main straight, accounting for the left at T2 immediately after the right.",
        "apex": "A controlled right apex should leave the car able to change direction cleanly.",
        "exit": "Do not insist on a full-width exit if it makes T2 too tight.",
        "gain": "Optimize the T1–2 combination; braking later is useful only if the second corner remains accessible.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T2": {
        "entry": "Approach from T1 with the right-to-left load transfer already planned.",
        "apex": "Rotate through the left without excessive speed loss at the transition.",
        "exit": "Open the car toward the flowing T3 right.",
        "gain": "Improve the release from the combination and compare speed carried toward the T4 braking area.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T3": {
        "entry": "Carry momentum from T2 through the northern right sweep.",
        "apex": "Use a broad, smooth arc and avoid abrupt throttle changes while the car is laterally loaded.",
        "exit": "Position and slow for the tighter right at T4.",
        "gain": "A small T3 compromise may allow more stable braking and a better T4 line.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T4": {
        "entry": "Reduce speed for the tighter northern right after the faster T3 approach.",
        "apex": "Choose enough rotation to avoid running out of exit road before T5.",
        "exit": "Accelerate toward T5 with room to follow its right-hand arc.",
        "gain": "Compare the full T4–5 connection; overshooting T4 often creates a second lift or steering correction.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T5": {
        "entry": "Enter from T4 with the diagonal run and the left loop at T6 ahead.",
        "apex": "Use the right arc to straighten the exit onto the diagonal.",
        "exit": "Build speed while reserving a clear braking zone before T6.",
        "gain": "A clean release onto the diagonal can matter more than a small increase in T5 apex speed.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T6": {
        "entry": "Enter the long left with the right at T6a immediately after it.",
        "apex": "Balance rotation and momentum, resisting a line that consumes all the exit road.",
        "exit": "Leave a usable approach for T6a, the corner feeding the long straight.",
        "gain": "Compare T6 and T6a together; the value of a change appears on the Hulman straight.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T6a": {
        "entry": "Approach from T6 with the car positioned for a clean right-hand exit.",
        "apex": "Test a later apex that reduces the steering needed as acceleration begins.",
        "exit": "Build speed along the Hulman straight as lateral demand falls.",
        "gain": "A small exit improvement has a long distance to pay back; compare speed near the next braking zone.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T7": {
        "entry": "Brake after the Hulman straight into the left, keeping the following right at T8 in view.",
        "apex": "Use enough entry momentum without closing the next corner with an over-wide exit.",
        "exit": "Prepare the T8 right in a single smooth transition.",
        "gain": "Compare the T7–10 sequence, including the speed carried out of its final tight corner.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T8": {
        "entry": "Approach from T7 ready to change from left steering to right.",
        "apex": "Use the right to establish the line for the left at T9.",
        "exit": "Avoid an exit that forces a sudden or very tight change of direction.",
        "gain": "Try a smaller exit width if it improves continuity through T9 and T10.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T9": {
        "entry": "Enter the left with T10 and the following outer section already in the plan.",
        "apex": "Treat this as a setup corner when necessary; its isolated minimum speed is not the main target.",
        "exit": "Open the entry to the right at T10.",
        "gain": "Time gained at T10 exit can outweigh a modest T9 sacrifice over the run toward T12.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T10": {
        "entry": "Arrive from T9 under enough control to turn right without overshooting.",
        "apex": "Test a line that finishes the tighter part early and opens the accelerating exit.",
        "exit": "Unwind toward the fast right at T11 and the approach to T12.",
        "gain": "Evaluate the whole acceleration run. Moving the apex is worthwhile only if the downstream speed improves.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T11": {
        "entry": "Carry speed through this broad right from T10.",
        "apex": "Maintain a smooth arc as the route joins the southern outer section.",
        "exit": "Prepare braking for the sharper right at T12, which leaves that outer section.",
        "gain": "A slightly lower T11 speed can be useful if it makes the T12 braking phase earlier and more stable.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T12": {
        "entry": "Brake for the right into the Snake Pit, with the tight left at T13 close behind.",
        "apex": "Rotate enough to enter the left cleanly; using maximum exit width may be counterproductive.",
        "exit": "Keep a good approach to T13 rather than accelerating into a narrow line.",
        "gain": "Compare the T12–14 sequence and the speed reached on the main straight.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T13": {
        "entry": "Approach from T12 into the tight left before the final right sweep.",
        "apex": "Test a later apex that lets the car unwind toward T14.",
        "exit": "Build throttle as the path opens, leaving a smooth transition into the right.",
        "gain": "This is the last tight corner before the main straight; traction and a clean exit matter strongly.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T14": {
        "entry": "Carry the T13 exit into the sweeping right leading to the main straight.",
        "apex": "Use a smooth arc without pinching the radius through an early turn-in.",
        "exit": "Unwind steering and continue accelerating onto the straight.",
        "gain": "Avoid a correction or lift that throws away the exit speed generated at T13.",
        "sourceIds": [
          "scca-trace"
        ]
      }
    },
    "reverse": {
      "T5": {
        "entry": "Approach along the diagonal into a left, followed by another left at T4.",
        "apex": "Use a flowing arc that preserves a workable T4 approach.",
        "exit": "Adjust speed for T4 without a needless acceleration burst between the bends.",
        "gain": "Look at the paired section time; a faster T5 exit can be wasted if it forces extra braking.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T4": {
        "entry": "Brake for this tighter left before the flowing left at T3.",
        "apex": "Choose an apex that allows progressive acceleration into the next arc.",
        "exit": "Carry useful momentum toward T3 while keeping the later T2 right in mind.",
        "gain": "Compare the run through T3 and the approach to T2, not just T4 minimum speed.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T3": {
        "entry": "Enter the broad left from T4 with a clear plan for the tighter right at T2.",
        "apex": "Keep steering smooth and avoid using all available grip for a speed that cannot be carried forward.",
        "exit": "Set up the T2 right before reaching the final road edge.",
        "gain": "A measured compromise here can improve the T2–1 sequence and the main-straight exit.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T2": {
        "entry": "Slow for the right from T3 and plan the immediate left at T1.",
        "apex": "Use the right as the setup corner for the final left.",
        "exit": "Keep enough lateral freedom to enter T1 from an open line.",
        "gain": "Optimize the pair by measuring beyond T1, where the long straight amplifies exit quality.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T1": {
        "entry": "Approach from T2 into the left that now releases onto the main straight.",
        "apex": "Test a later apex that permits earlier steering unwind and controlled power application.",
        "exit": "Build speed along the main straight without a final corrective steering input.",
        "gain": "Physical T1 changes from a braking corner to a major exit-priority corner.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T6": {
        "entry": "Enter the long right after the physical T6a left and finish the double-loop sequence.",
        "apex": "Compare a rounded line with a later rotation that opens the diagonal exit.",
        "exit": "Build speed toward physical T5 as the steering unwinds.",
        "gain": "This is the exit-priority loop in reverse; judge the result on the diagonal run.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T6a": {
        "entry": "Brake after the reversed Hulman straight into a tight left, followed by the long right at T6.",
        "apex": "Control the left rotation while preserving room to enter the next loop.",
        "exit": "Avoid a wide exit that leaves a cramped T6 approach.",
        "gain": "The forward straight-exit corner is now the braking corner; compare both loops instead of copying the forward trace.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T7": {
        "entry": "Approach from T8 into the right that now leads onto the Hulman straight.",
        "apex": "Test an apex that permits earlier steering unwind and progressive throttle pickup.",
        "exit": "Build speed down the long reversed straight.",
        "gain": "The straight-exit priority moves from physical T6a to physical T7.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T8": {
        "entry": "Enter the left after physical T9 with the final right at T7 in view.",
        "apex": "Use the left to create room for T7 instead of maximizing an isolated apex speed.",
        "exit": "Stay able to turn right from an open approach.",
        "gain": "Measure gains at the far end of the Hulman straight, not at the exit of this setup bend.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T9": {
        "entry": "Arrive from the left at T10 and change to the right.",
        "apex": "Keep the line compact enough to connect smoothly to the left at T8.",
        "exit": "Prepare the next reversal before using all the available road.",
        "gain": "A more continuous T10–7 sequence can beat a faster-looking but corrective path.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T10": {
        "entry": "Brake from the fast outer section into a tighter left leading back into the infield.",
        "apex": "As the reverse arc tightens, preserve enough speed margin to complete the rotation.",
        "exit": "Place the car for the right at T9 instead of demanding an immediate full-width exit.",
        "gain": "The forward opening exit becomes a tightening entry. Compare stable rotation and sector time rather than late-braking distance.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T11": {
        "entry": "Approach through the southern outer section from physical T12.",
        "apex": "Use a smooth left arc while anticipating the tighter physical T10 left ahead.",
        "exit": "Begin the required speed adjustment where braking can be combined with the remaining steering demand.",
        "gain": "Extra speed here is wasted if it produces an abrupt or missed T10 entry.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T12": {
        "entry": "Enter this left from the Snake Pit rather than from the fast outer section.",
        "apex": "Test an exit-oriented apex that opens the run through the physical T11 left.",
        "exit": "Accelerate onto the outer section while planning the later T10 braking point.",
        "gain": "Its role changes from braking-and-setup to acceleration; compare the entire T12–10 run.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T13": {
        "entry": "Brake for the tight right after the sweeping left at physical T14.",
        "apex": "Rotate without letting a wide exit compromise the left at T12.",
        "exit": "Keep the car positioned to make the immediate left cleanly.",
        "gain": "The forward traction corner becomes a link before T12; compare the exit from that next corner.",
        "sourceIds": [
          "scca-trace"
        ]
      },
      "T14": {
        "entry": "Approach from the reversed main straight into a fast left followed by the tight right at T13.",
        "apex": "Do not inherit the forward near-flat assumption; choose a line that permits the needed deceleration.",
        "exit": "Arrive at T13 with speed removed and a useful entry position.",
        "gain": "This is a critical reversal of roles: optimize the complete main-straight-to-Snake-Pit braking sequence.",
        "sourceIds": [
          "scca-trace"
        ]
      }
    }
  }
};
