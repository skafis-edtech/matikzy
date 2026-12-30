# Docs

Updated: 2026-05-07

> **Tip**: if lazy to read, analyze, learn - just drop the pure command javascript file to some LLM and ask what you want, it will format for you.

_Note: syntax checks atm are minimal._

Comments: use `//` to add comment (to the end of line).

Commands:

- [function](./commands/function.js) - DONE, has issues,
- [interval-arcs](./commands/interval-arcs.js) - almost done,
- [unit-circle](./commands/unit-circle.js) - started,
- [geometry](./commands/geometry.js)
  - triangle - in progress,
  - circle - in progress,
  - cuboid - not started,
  - cone - not started,
  - cylinder - not started,
  - parallelogram - in progress,
  - quadritelateral-pyramid - not started,
  - triangle-pyramid - not started.

TODO: add colors (?)

## `function`

Start with `function` and then add components.

### Size

`function[small]: ...`

`function[medium]: ...` or just `function: ...`

`function[large]: ...`

### Grid

`function[grid]: ...`

With size - size first: `function[small][grid]: ...`

### Axes

This and other components go after the `function:` part, indicated by keyword, can be separated by any whitespaces.

```
function:
axes Ox [-2;3] {1=A; 2=x_B} x2 Ox [-2;3] {all} x0.5
```

- `Ox` and `Oy` indicates the axis.
- `[start;end]` indicates approximate start/end of axes. If not mentioned - defaults to `[-3;3]`.
- `{-1;0;1}` or `{all}` or `{-1=A; 0=B; 1=C}` indicates the ticks to show on the axis, `=` assigns different label. If not mentioned - defaults to `{}`.
- `x2` or `x0.5` indicates the axis scaling. If not mentioned - defaults to `x1`.

### Graph

```
function:
axes Ox [-3;3] {all} Oy [-1;4] {all}
graph line y=2x+1/2
graph line (-1;2) (2;3) -- dotted
graph parabola y=-x^2+3x+2
graph hyperbola k=-3 x[-1;] >>f(x-1) >>f(x)+3
graph generic smooth (1;0) ^(2;7) v(3;-1) (4;0)
```

`graph` + `<type>` + `<specification>` + `<x and y ranges>` + `<transformations>` + `-- dotted or dashed or solid` + `-- blue, green, red, gray`

Types:

- line: `y=kx+b` or `x=a` or `(x_1; y_1) (x_2; y_2)`.
- parabola: `y=ax^2+bx+c` or `y=a(x-r1)(x-r2)` or `y=a(x-m)^2+n` or `(x_1; y_1) (x_2; y_2) (x_3; y_3)`. If not mentioned - defaults to `y=x^2`.
- cubic: `y=ax^3+bx^2+cx+d` or `(x_1; y_1) (x_2; y_2) (x_3; y_3) (x_4; y_4)` (has issues).
- hyperbola: `k=a`
- sqrt, cbrt.
- exp, log: `a=2` or `a=1/2` or `a=0.5` and no other. Default - `a=2`.
- sin, cos, tg, ctg. OX axis scaled by pi/2. That means that 1 means pi/2, 2 means pi etc. And actual graph is not trig(x), but trig(pi/2 x).
- circle: `(x; y) r=a`
- generic smooth: through what points going, `v(x;y)` means "bottom" vertex, `^(x;y)` means "top" vertex, `(x;y)` means not a vertex.
- generic: `(x;y) (x;y) ...` or `y=abs(sin(x^5))...` (free form).

Ranges:

- `x[from;to]`
- `y[from;to]`

Transformations:

```
  >>f(x)+a
  >>f(x+a)
  >>-f(x)
  >>af(x)
  >>f(-x)
  >>f(ax)
  >>|f(x)|
```

### Point

```
function:
graph parabola x[-1;1]
point (-1;1) [A]
point (1;1) (B)
point (0;0) ()
point (2;1) C top left x-line y-line
```

- `[label]` means filled
- `(label)` means hollow
- `label` means just a label
- `x-line` - to the x axis
- `y-line` - to the y axis
- `top left` or `bottom` or `right` - position of the label relative to the point. Default - I:top right, II:top left, III: bottom left, IV:bottom right.

### Area

```
function:
axes Ox[-3;6] Oy[-3;4]
point (0;0) O
point (0;3) [3]
point (3;0) [3]
graph circle r=3
graph parabola y=1/3(x-3)^2
area (2;1) S_1
```

Bucket fill for area, optional label in the center.

Also possible to choose the fill style, same as in geometry:

```
area (2;1) S_1 -- solid light
area (2;1) S_1 -- none
```

None (label only), solid (default), solid light, blue, green, red, gray.

### Angle

```
function[large]:
graph line y=-x+2
angle (0;2) (2;0) (3;0) 135^\circ
```

Tree points as in `$\angle ABC$` notation + optional label.

### Examples

```
function[large]:
axes Oy[-1;4]{0;1;3} Ox[-1;5]{0;2;4}
graph parabola (0;0) (2;3) (4;4)
graph parabola (-1;4) (2;3) (4;1)
graph line (0;0) (4;1)
point (0;2.3) _{y=f(x)}
point (2.5;2.5) _{y=g(x)}
point (3.8;1.2) _{y=h(x)}
point (2;3) []
point (4;1) []
area (2;1)
```

![alt text](img/image.png)

```
function[large]:
axes Ox[-1;4]{0;1} Oy[-1;4]{1;2}
point (0;2) []
point (0;0) []
graph sqrt >>f(x)+2
```

![alt text](img/image-1.png)

```
function:
axes Oy[-0.8;0.8]{-1;0;1} x2 Ox[-0.5;2]{1/3=30^\circ; 1=90^\circ; 5/3=150^\circ; 2=180^\circ} x3
graph sin
graph line y=0.5
point (0.3333;0.5) [] x-line
point (1.6666;0.5) [] x-line
```

![alt text](img/image-2.png)

### Issues

- graph: domain/range issue. Even points outside the viewport are sometimes calculated that leads to calculation errors, e.g. function exp. (u19750).
- `function: graph cubic (-0.5;0) (0;1) (2;0) (5;0)`
- labels - axis label with `\text{}`, point label with `\sin x` with space! --- introduce `""`? 
```(point (5;1) [y=\sin x]
point (4;1) y=\cos\;x top)```
- function large points too big.
- axes cut off exactly (?)
- `angle A` in parallelogram:
```
geometry:
quadrilateral parallelogram new ABCD
label A label B label C label D
label AB 6
label AD 9
label angle A 60^\circ
mark angle A
```
- TODO: Volume of revolution diagram.

## `geometry`

Start with `geometry` and then add components.

### Size

`geometry[small]: ...`

`geometry[medium]: ...` or just `geometry: ...`

`geometry[large]: ...`

### Circle as basis

_Note: only one basis can be chosen._

_Note: after the keyword "new" the point names can be not mentioned, defaults to ABC, O-OX, ABCDA1B1C1D1, SABC, SABCD etc._

```
geometry:
circle new O-OX
```

`circle + new + <name(center, ray to right)>`

(if name not mentioned - defaults to `O-OX`)

default is radius 2, but can be changed with:

```
circle 5 new
```

Line style:

```
geometry:
circle new O-OX -- dashed red  % solid (default) | dotted | dashed | thick | none 
+ blue | green | red | gray
```

```
geometry:
triangle new ABC
circle circumscribe ABC new O-OX -- dotted
```

### Triangle as basis

```
geometry:
triangle right isosceles new A[B]C >>rot >>rot120 >>invert
```

`triangle + <angular type> + <sides type> + new + <name + special vertex> + [<rotations and inversions>]`

or

```
geometry:
triangle AAS 120 30 5 new ABC >>rot >>rot120 >>invert
```

`triangle + <congruence rule> + <3 parts> + new + <name> + [<rotations and inversions>]`

angular types:

- acute (default, if not mentioned)
- obtuse (special vertex - obtuse angle, default A)
- right (special vertex - right angle, default A)

side types:

- scalene (default, if not mentioned)
- isosceles (special vertex - different one, default B, if acute)
- equilateral (only acute)

congruence rules (starts with the vertex C, goes clockwise):

- SSS, SAS, ASA and AAS.

```
  ┌──────┬───────────────────────────┐
  │ Mode │          Values           │
  ├──────┼───────────────────────────┤
  │ SSS  │ side CA, side AB, side BC │
  ├──────┼───────────────────────────┤
  │ SAS  │ side CA, angle A, side AB │
  ├──────┼───────────────────────────┤
  │ ASA  │ angle C, side CA, angle A │
  ├──────┼───────────────────────────┤
  │ AAS  │ angle C, angle A, side AB │
  └──────┴───────────────────────────┘
```

3 parts:

- 3 numbers, in congruence rule order sides and angles.

rotation (clockwise) and inversion:

- `>>rot` makes next side of triangle "sitting" horizontally.
- `>>rot120` or `>>rot-240` tells in degrees the rotation (as you see in eexample it can be a negative number).
- `>>invert` mirrors by Y axis.

### Quadrilateral as basis

Again starting from bottom left, going clockwise with notation ABCD (default is ABCD).

Includes rotation, like in triangle.

```
geometry:
quadrilateral square new ABCD >>rot45
```

```
quadrilateral square 4 new ABCD // this length is default, can be omitted
quadrilateral rectangle 5.5 3 new ABCD // these lengths are default, can be omitted
quadrilateral parallelogram 5 60 3 new ABCD // this side angle side are default, can be omitted
quadrilateral rhombus 4 60 new ABCD // this side and angle are default, can be omitted
quadrilateral trapezoid 30 12 60 4 new ABCD // these lengths are default, can be omitted
quadrilateral right trapezoid 30 10 3.5 new ABCD // these lengths are default, can be omitted
quadrilateral isosceles trapezoid 60 8 4 new ABCD // these lengths are default, can be omitted
quadrilateral SSSSD 1 2 3 4 2 new ABCD
quadrilateral SSSDD 1 2 3 2 3 new ABCD
quadrilateral ASASA 90 3 90 3 90 new ABCD
quadrilateral SASAS 3 90 3 90 3 new ABCD
```

Free form (D-diagonal) (listing starts with bottom right (D vertex), goes clockwise):

- SSSSD
- SSSDD
- ASASA
- SASAS

```
  ┌───────┬──────────────────────────────────────────────────────┐
  │ Mode  │          Values                                      │
  ├───────┼──────────────────────────────────────────────────────┤
  │ SSSSD │ side DA, side AB, side BC, side CD, diagonal DB      │
  ├───────┼──────────────────────────────────────────────────────┤
  │ SSSDD │ side DA, angle AB, side BC, diagonal DB, diagonal AC │
  ├───────┼──────────────────────────────────────────────────────┤
  │ ASASA │ angle D, side DA, angle A, side AB, angle B          │
  ├───────┼──────────────────────────────────────────────────────┤
  │ SASAS │ side DA, angle A, side AB, angle B, side BC          │
  └───────┴──────────────────────────────────────────────────────┘
```

### 3d as basis

```
geometry:
cube new ABCDA1B1C1D1
cube 4 new
cuboid 3x4x5 new
```

3x4x5: length x width x height: AD x AB x AA1

```
geometry:
pyramid quad 4 4 new SABCD
pyramid quad right 2 3 new
```

first number - basis, second number - height. If omitted - both 4.

right - the BS is the height.

```
geometry:
pyramid tri 3 4 new >>rot
```

first number - basis, second number - height. If omitted, default 7 6. >>rot is just making variations of pyramid base, no possibility of free rotation. Only discrete.

Note: possible only 3 types of pyramids - regaular triangular, regular quad, right quad (base still square).

Every pyramid also defines the base center O (no "new" needed) — the foot of the height for regular pyramids. A pyramid named with O itself (e.g. "new OABC") or a later "new O" takes precedence.

```
geometry:
pyramid tri new SABC
line segment SO -- dashed
mark O
label O O
```

TODO: any type of base, any height point on the base.

```
cone 2 4 new SO-OX
cylinder 2 4 new O-OX-O1-O1X1
sphere 2 new O-OXY  % O-OX circle and O-OY center elipse
prism tri 7 6 new ABCA1B1C1
```


### Another bases

```
geometry:
parallels new AA1BB1 // bottom is AA1, top is BB1
label BB1 l_2 -- end
```

### Naming

_To be able to skip naming and not being able to use the point later_

_To be extended, more accurate for lines, rays, segments; triangle angle_

Points, line segments, angles, triangles, circles - have their own notation for naming, but by default they are not labeled on the image. They can have different labels than names (tho it would be a bit consufing).

**Point**: single uppercase english alphabet letter with optional following single digit, e.g. A, C, A1, K9.

**Line**: two points, ray and arrow direction matters, e.g. AB, B2C, C2D4.

**Angle**:

- three points, e.g. A1BC
- `angle` + one point, e.g. angle A, that means XAY or YAX for some points X and Y.
- can have amended word `bigger` that means taking the >180 degree angle, not the smaller <180 angle, e.g. angle A1 bigger.

**Triangle**:

- used for now only in triangle segments drawing section.
- three points, e.g. ABC.

**Circle**:

- 3 points, dash between first and two others. one of those two others should be the same as the single one, e.g. A-AB, or K-M1K. the single letter marks center, the two letters marks a ray to the right, B is a point on circle to the right from the center (0 degrees).

**Pyramid**

- triangular: SABC
- quad: SABCD

**Cone**

- SO-OX

**Cuboid**

- ABCDA1B1C1D1

**Cylinder**

- O-OX-O1-O1X1

### Triangle segments

```
geometry:
triangle new KLM
line perpendicular bisector KLM KL new A B
line angle bisector KLM M new D
line median KLM K new E
line altitude KLM K new F
line midsegment KLM KL LM new G H
```

`line + <triangle segment name> + <triangle name> + <indicative sides or verteces> + new + <names of new verteces>`

### More triangle - circles

```
geometry:
triangle new ABC
circle inscribe ABC new O-OX K L M
circle circumscribe ABC new O-OX
```

Inscribing into triangle - KLM are the touchpoints (each is in the opposite of correcpoinding mentioned triangle vertex: ABC - KLM - BC,AC,AB). And Circumscribing around triangle.

### Circle part - tangent

```
geometry:
circle new O-OX
line tangent O-OX X new Y
```

draws a tandeng through point X laying on circle O-OX. Y point is on tangent, a bit further, mostly just to indicate the tangent line later.

### Point (dividing segment, on circle, on line)

```
geometry:
triangle new ABC
point AB 1:4 new K
```

Creates new point (not labeled, not marked yet) on segment AB, dividing into parts with proportion 1:4, naming new point K.

For circle it's just indicating rotation angle:

```
point A-AB 120 new G
```

For line, you can add a point at a certain distance form another point on line.

```
point AB A 5 right new C
```

right or left is optional, default is right.

This example puts point C on AB line, 5 parts to the right form point A.

### Line

Possible issues with ray naming, when line has more than 2 points indicated.

```
geometry:
triangle new ABC
point AB 1:4 new K
line segment CK
line AB
line ray BC
line arrow CK
line distance C AB new K
```

line altitude ABC C new K

Draws new:

- line
- line segment
- line ray
- line arrow
- line distance

Line segment cuts off the (if already existing) line or ray excess.

Line extends (if already existing) segment or ray.

Also possible to do dashed or dotted with (default - solid):

```
line AB -- dashed
line AB -- dotted
line AB -- thick
line AB -- none
line AB -- solid
```

Possible color change (blue, green, red, gray) for:
- lines,
- segments,
- rays,
- arrows,
- parallel/perpendicular lines,
- sides,
- arcs and
- circles.

```
line AB -- dashed red
line segment CK -- blue
arc O-OX KL -- thick green
```

Also possible to draw a perpendicular line or parallel line:

```
line parallel AB C new D // draws a parallel line CD that goes parallel with AB through existing point C (not on line AB)
line perpendicular AB C new D // draws a perpendicular line CD to the AB through AB line point C.
```

**line shortcuts**

`line segment AB,BC -- dashed,CD`

### Arc and circle transform

```
geometry:
circle new O-OX >>h0.5 // becomes an oval/ellipse, the Y axis is shrunk by 0.5
point O-OX 90 new K
point O-OX -90 new L
arc O-OX KL bigger -- dotted
arc O-OX KL -- none
```

### Label

```
geometry:
triangle new ABC
label A A
label a a
label angle A 1
```

Labels point, segment, angle. Default - point the same as name, segment - lowercase letter default name (**only** if on triangle side), angle - enumerating 1, 2, 3 etc.

For segment label - if more than 3 symbols, aligns with the line.

Labels have default positions, but can be explicitly stated. For point choose "top bottom, left right", for segment/line choose "left right, horizontal aligned, end center". center is default, others idk what's default.

```
label A B -- top right center
label AB x\;\mathrm{cm} -- left horizontal end
```

Also labeling circle arcs (where with angle) (bigger means taking the bigger of 2 arcs):

```
label arc O-OX AB bigger 220^\circ
```

### Mark

```
geometry:
triangle new ABC
mark A
mark a III
mark angle A bigger II
mark BCA right
```

Marks point as point, segment with ticks in the center, angle with arcs or right angle. point has no variation in marking, segment and angle Is indicates number of ticks/arcs. Default is enuerating I, II, III.... For angles can be "right" instead of Is.

### Label and mark shortcuts

```
geometry:
triangle new ABC
lm AB c I,A,BAC \alpha II,AC I
label C,angle C 3{,}5 -- left
mark B,BC II
```

"-- label" for cube, cuboid, pyramid or prism. e.g. "sphere new O-OXY -- label"

lm - label and mark.

possible comma separated lists, label names cannot be I,II,III...

### Area

```
geometry:
circle new O-OX
point O-OX 30 new A
point O-OX -30 new B
line segment OA
line segment OB
// line segment AB
area OAB
```

Depending on if the line segment AB exists or not, a sector or triangle would be filled out.

Also possible to choose the middle label and fill style.

```
area OAB S_1 -- none
area OAB -- solid light
```

None, solid, solid light. + blue, green, red, gray.

### Shortcuts

Yes, everything is possible with current setup (pretty much). But sometimes it's a bit exhaustive, so for that there are shortcuts.

**Figures from points**

The `new` keyword was used for triangle, circle, quad - all as basis figures. But we can create these things on already existing graphic.

```
geometry:
quadrilateral square new ABCD
point AB 1:2 new K
point BC 1:2 new L
point CD 1:2 new M
point DA 1:2 new N

// New figures from points
quadrilateral ABMN
point MN 1:3 new X
triangle ACX
circle D-DN
sphere D-DN
```

**Inscribe circle into a quadrilateral**

```
geometry:
circle new O-OX
point O-OX 200 new K
point O-OX 100 new L
point O-OX 340 new M
point O-OX 260 new N
line tangent O-OX K new E
line tangent O-OX L new F
line tangent O-OX M new G
line tangent O-OX N new H
point NH intersect KE new A
point KE intersect LF new B
point LF intersect MG new C
point MG intersect NH new D
line segment AB
line segment BC
line segment CD
line segment AD
% then label
label A label B label C label D
label AB 9
label BC 10
label CD x
label AD 6 -- right
```

Shortcut:

```
geometry:
circle new O-OX
quadrilateral circumscribe O-OX 100 200 260 340 new ABCD K L M N % default are these angles
quadrilateral trapezoid circumscribe O-OX new ABCD % angles 90 160 270 40 (ABCD always goes from bottom left corner clockwise, like the square)
quadrilateral trapezoid isosceles circumscribe O-OX new ABCD % angles 90 150 270 30
quadrilateral trapezoid right circumscribe O-OX new ABCD % angles 90 180 270 40
quadrilateral circumscribe O-OX new ABCD K L M N % optional tangent points on AB, BC, CD, DA
```


**Circumscribing quadrilateral**

TODO...

**Inscribing sphere in a cube (not exact!)**

```
geometry:
cube new ABCDA1B1C1D1
line segment AC1 -- none
line segment A1C -- none
point AC1 intersect A1C new O

line segment DC1 -- none
line segment D1C -- none
point DC1 intersect D1C new X
point DC1 intersect D1C new Y

sphere O-OXY
```

shortcut:
```
geometry:
cube new ABCDA1B1C1D1
sphere inscribe ABCDA1B1C1D1 new O-OXY
```

**Circumscribing sphere around a cube (not exact!)**

```
geometry:
cube new ABCDA1B1C1D1
line segment AC1 -- none
line segment A1C -- none
point AC1 intersect A1C new O 

sphere O-OC1X % Yes it's a mess with the elipse naming with X...
```

Shortcut:

```
geometry:
cube new ABCDA1B1C1D1
sphere circumscribe ABCDA1B1C1D1 new O-OXY
```

### From basic principles

TODO: make everything from points and lines.

### Examples

```

geometry:
circle new O-OX
point O-OX 85 new C
point O-OX -30 new B
point O-OX -135 new A
line segment OB line segment OA line segment AC line segment CB
mark O mark A mark B mark C
label O label A label B label C

```

![alt text](img/image-6.png)

```

geometry:
triangle right new BA[C]
label a label b label c label angle B \beta
mark angle B I mark angle C right

```

![alt text](img/image-7.png)

```

geometry:
circle new O-OX
point O-OX 40 new D
point O-OX -30 new B
point O-OX 130 new C
point O-OX -150 new A
mark A mark B mark C mark D
label A label B label C label D
line segment AD line segment CB
point AD intersect BC new E
mark E label E -- bottom
label CE 10 label ED 6 label AE 4

```

![alt text](img/image-8.png)

### Issues

- need language support for LT.
- make shortcuts for circle, the same way as is for triangle.
- cones not scaling up/dpwn with geometry large/small
- can't remove lines in cuboid with -- none.
- shortcuts more in general
- shortcuts for figure with labels
- labels shorter notation (listing out???)
- make possible to skip naming in figures! less boilerplate...
- !!! fix quad pyramid naming, doesnt have D point.
```
geometry:
pyramid quad 2 5 new
point AC 1:1 new O
label S label A label B label C label D label O
line segment AC -- dashed
line segmen BD -- dashed
```

## `interval`

Start with `interval` and then add components.

### inline

This is the main section, everything can be written into one line (except for arcs and parabolas).

TODO: make it possible to write in multiline syntax the inline thing.

TOOD: allow adjust the line segment lengths.

```
interval:
inline ^{V'(\alpha)}_{V(\alpha)} __ (0) _+_up [^{\arcsin \frac{\sqrt3}{3}}]{x_{max}} _-_down (\frac{\pi}{2}) __ >\alpha
```

The inline specification has elements, they can have spaces between, but can only have no spaces.

`^{V'(\alpha)}_{V(\alpha)}` - shows above and below line labels at the beginning (left side),

then goes elements:

- hatched/plain line segment: `==` or `__`,
- mark above line segment, between hatched/plain symbols, e.g.: `_+_`,
- point: hallow `(label)`, full `[label]`, spike `|label|`,
- arrows below, indicated after the line segment element, can be up or down: `_+_up` or `=-=down`,
- label below even the arrows, indicated after the point: `[label]{x_{max}}`

then the arrow: `> x`. Optional, can be no arrow, can be no arrow label.

### arcs

```
interval:
inline ^{f'(x)}_{f(x)} __ [\frac1e] _+_up |e| _-_down [e^3] __ >x
arcs -- closed-only
```

can be:
- all
- closed-only
- no-left
- no-right

default is all.

Can also specify exacly which ponts to connect with the arc:

```
interval:
inline __[]__[]__[]__[]__>x
arcs -<1>
arcs <1>-<2>
arcs <2>-
```

and can also specify multiple, to avoid the boilerplate code:

```
interval:
inline __[]__[]__[]__[]__>x
arcs -<1>-<2>-
```

### hatch

Also, similarly to the arcs, can specify exact hatching between points. For the same interval max 4 hatches (top lean left, top lean right, bottom lean left, bottom lean right).

```
interval:
inline __[]__[]__[]__[]__>x
hatch -<1>
hatch <1>-<3>
hatch <2>-
```

Can also specify leaning direction of hatching explicitly:

```
interval:
inline __[]__[]__[]__[]__>x
hatch -<1>
hatch <1>-<3> -- top right
hatch <2>- -- bottom left
```

### parabola

```
interval:
inline _-_ |n_1| =+= |n_2| _-_ >x
parabola n_1 n_2 -- down
```

Adds a parabola, going through 2 points. The line should have at least 2 points. Points can also be specified with indexes (especially when labels are doubling):

```
interval:
inline _-_ |n_1| =+= |n_2| _-_ >x
parabola <1> <2> -- down
```

Need to specify 2 points. If not specified - defaults to the first 2.

Can be:
- down
- up

default is up.

### Examples

```
interval:
inline _-_ (0) =+= (4) _-_ >x
arcs
```

![alt text](img/image-3.png)

```
interval:
^{S'(a)}_{S(a)} __ (0) _+_up |1\frac13| _-_down (4) __ >a
arcs -- closed-only
```

![alt text](img/image-4.png)

```
interval:
inline _-_ |n_1| =+= |n_2| _-_ (4) __ >x
parabola n_1 n_2 -- down
```

![alt text](img/image-9.png)

### Issues

- not possible to do hatching from -infty to +infty
- not possible to have no points at all (plain line)
- not possible to adjust the segment lengths / distances between points
- generic tan?

## `unit-circle`

Start with `unit-circle` and then (optionally) add commands.

rotangle - rad/deg, label, point (hallow, fill, none; label)

```
unit-circle:
point 240 new M
point 0 new X    // optional, X at 0° is always implicit
label M [M(x;y)]
rotangle X-M 240^\circ
```

- x-line y-line, solid dashed dotted - default dotted. `(x-line | y-line) <point> [<label>] [-- dashed | -- solid] [right-angle]`

```
x-line M -- dashed right-angle
y-line M y_M 
```

- angle: same as rotangle just without arrow and without spiraling (angle -360 to 360).

- line: only x=a or y=a

`line x=1`

### issues

- no tangent line functionality yet.

## `venn`

Venn diagram.
