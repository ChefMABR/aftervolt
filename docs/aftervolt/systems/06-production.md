# 06 Items, recipes, machines, and factory math

**Start in M1. Depends on 01 and 07; electrical machines integrate in M3.** Use data definitions with stable keys. Start with ore, alloy, circuits and rations. Give items quantity units, stack limits and tags. Recipes declare input/output vectors, work units, machine class, required technology, worker requirements and power profile. Support multiple ingredients, multiple outputs and byproducts in the schema.

Each station has input and output buffers and an optional active batch. Material paid into work-in-progress remains accounted for until completion or explicit cancellation. Reserve output capacity or hold a completed batch when blocked. A machine reports idle, missing input, working, output blocked or power-limited with a reason. Manual and automatic machines use the same batch lifecycle.

Each starter production station has one operator slot. Claim the slot atomically when assigning manual work, and release it on completion or cancellation. A second worker sees who holds the slot and can haul, choose another job, or use another station. Pickup and delivery use loading access and do not consume the operator slot. Housing, storage and later buildings with multiple workstations define their own capacities. Automatic batches claim machine capacity and need no worker slot while running unattended.

Initial chain keeps the prototype yields: gather 3 ore in 3 seconds, turn 3 ore into 2 alloy in 4 seconds, turn 2 alloy into 1 circuit in 5 seconds. At full effort and with no travel or blocking, one station each supports 0.2 circuit/s or 12/min. A sustained running press consumes 24 alloy/min and that alloy needs 36 ore/min. Actual output depends on uptime, labor, power and delivered material. Show nominal rate versus rolling realized rate and blocked time by cause. Permit fractional work progress while inventory remains integral.

M3 introduces a multi-stage grow-light build, with exact batches in the [industrial content catalog](14-industrial-content.md). A craft order specifies recipe, requested batches, priority and destination. Resolve supply through [logistics](07-logistics.md), and keep reusable tools or catalysts distinct from consumed inputs. Jobs record planned, reserved, started, completed and cancelled quantities separately. Handcrafting requires a worker and a tool or bench capability. Automated stations run configured recipes with delivered supplies and allocated power.

Add typed solid and fluid ports, co-product backpressure, alternate recipes, and recipe-specific waste or salvage rules as process industry arrives. Reserve the full output vector atomically or retain it in completed work until every output can be committed. Changing a machine's recipe must preserve existing inputs and completed goods under an explicit drain or cancellation policy. See [resources and extraction](13-resources.md) and [factory control](15-factory-control.md).

**Accept when** recipe accounting reconciles inputs, outputs and WIP, a blocked press resumes without duplication, and the inspector explains the difference between theoretical and measured throughput.

