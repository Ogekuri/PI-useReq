/**
 * @file fixture_systemverilog.sv
 * @brief Clean SystemVerilog fixture demonstrating lowRISC style, SV constructs, and Doxygen tags.
 */

`define FIXTURE_SV_RESET_VAL 8'h00

/**
 * @brief Top-level SystemVerilog register stage following lowRISC naming rules.
 * @param[in] clk_i {logic} Rising-edge clock input.
 * @param[in] rst_ni {logic} Active-low asynchronous reset input.
 * @param[in] valid_i {logic} Incoming valid flag.
 * @param[in] data_i {logic [Width-1:0]} Incoming data payload.
 * @param[out] valid_o {logic} Registered outgoing valid flag.
 * @param[out] data_o {logic [Width-1:0]} Registered outgoing data payload.
 * @satisfies REQ-012, REQ-013, REQ-965
 */
module fixture_systemverilog #(
  parameter int Width = 8
) (
  input  logic             clk_i,    ///< Rising-edge clock input.
  input  logic             rst_ni,   ///< Active-low async reset.
  input  logic             valid_i,  //!< Incoming valid flag.
  input  logic [Width-1:0] data_i,   /**< Incoming data payload. */
  output logic             valid_o,  ///< Outgoing valid flag.
  output logic [Width-1:0] data_o    /**< Outgoing data payload. */
);
  localparam logic [Width-1:0] ZeroVal = '0;

  /**
   * @brief Two-state FSM enumeration.
   */
  typedef enum logic [1:0] {
    StateIdle   = 2'b00,
    StateActive = 2'b01,
    StateDone   = 2'b10
  } state_e;

  /**
   * @brief Packed data packet descriptor.
   */
  typedef struct packed {
    logic             valid;
    logic [Width-1:0] payload;
  } packet_t;

  packet_t pkt_q;
  state_e  state_q;

  /**
   * @brief Saturating increment helper preserving apostrophe literals.
   * @param[in] val_i {logic [Width-1:0]} Current value.
   * @return Incremented value.
   */
  function automatic logic [Width-1:0] bump_val(input logic [Width-1:0] val_i);
    if (val_i == '1) begin
      return `FIXTURE_SV_RESET_VAL;
    end
    return val_i + Width'(1);
  endfunction

  always_ff @(posedge clk_i or negedge rst_ni) begin
    if (!rst_ni) begin
      pkt_q   <= '{valid: 1'b0, payload: ZeroVal};
      state_q <= StateIdle;
    end else if (valid_i) begin
      pkt_q.valid   <= 1'b1;
      pkt_q.payload <= bump_val(data_i);
      state_q       <= (state_q == StateDone) ? StateIdle : StateActive;
    end else begin
      pkt_q.valid   <= 1'b0;
      pkt_q.payload <= ZeroVal;
      state_q       <= StateDone;
    end
  end

  assign valid_o = pkt_q.valid;
  assign data_o  = pkt_q.payload;

  property p_reset_clears_valid;
    @(posedge clk_i) (!rst_ni) |-> (!valid_o);
  endproperty

  a_reset_clears_valid: assert property (p_reset_clears_valid);
endmodule
