// CHEMIN: src/main/java/shop/OrderController.java
// ATTENDU: requête SQL
// ATTENDU: Spring : protection CSRF désactivée
@RestController
public class OrderController {
  @GetMapping("/orders")
  public List<Order> find(@RequestParam String status) {
    String sql = "SELECT * FROM orders WHERE status = '" + status + "'"; // VULN:sql
    return jdbc.query(sql, mapper);
  }
  protected void configure(HttpSecurity http) throws Exception {
    http.csrf().disable(); // VULN:config
  }
}
