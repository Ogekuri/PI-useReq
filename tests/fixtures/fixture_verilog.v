/**
 * @file fixture_verilog.v
 * @brief Clean Verilog-2005 fixture demonstrating lowRISC style, Doxygen tags, and HDL literals.
 */

`default_nettype none

`define FIXTURE_VERILOG_MAX_COUNT 8'hFF

/**
 * @brief Parameterized saturating byte counter in Verilog-2005.
 * @param[in] clk_i {wire} Rising-edge clock input.
 * @param[in] rst_ni {wire} Active-low synchronous reset input.
 * @param[in] en_i {wire} Count enable signal.
 * @param[in,out] count_o {reg [Width-1:0]} Current counter value output.
 * @satisfies REQ-012, REQ-013, REQ-965
 */
module fixture_verilog #(
  parameter integer Width = 8
) (
  input  wire             clk_i,   ///< Rising-edge clock input.
  input  wire             rst_ni,  ///< Active-low synchronous reset.
  input  wire             en_i,    //!< Count enable signal.
  output reg  [Width-1:0] count_o  /**< Counter output register. */
);

  localparam integer InitVal = 0;

  /**
   * @brief Computes the next counter value with apostrophe literals.
   * @param[in] cur_i {reg [Width-1:0]} Current count value.
   * @param[in] inc_i {reg} Enable increment flag.
   * @return Next counter value.
   */
  function automatic [Width-1:0] next_count;
    input [Width-1:0] cur_i;
    input             inc_i;
    begin
      if (inc_i == 1'b1) begin
        if (cur_i == `FIXTURE_VERILOG_MAX_COUNT) begin
          next_count = InitVal[Width-1:0];
        end else begin
          next_count = cur_i + 8'd1;
        end
      end else begin
        next_count = cur_i;
      end
    end
  endfunction

  always @(posedge clk_i) begin
    if (!rst_ni) begin
      count_o <= InitVal[Width-1:0];
    end else begin
      count_o <= next_count(count_o, en_i);
    end
  end

endmodule

`default_nettype wire
