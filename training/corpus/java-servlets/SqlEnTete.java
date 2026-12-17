// CHEMIN: src/main/java/app/SqlEnTete.java
// ATTENDU: requête SQL
@WebServlet("/SqlEnTete")
public class SqlEnTete extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = "";
    if (request.getHeader("X-Filtre") != null) param = request.getHeader("X-Filtre");
    param = java.net.URLDecoder.decode(param, "UTF-8");
    String sql = "SELECT * FROM comptes WHERE nom = '" + param + "'";
    java.sql.Statement st = DatabaseHelper.getSqlStatement();
    st.execute(sql); // VULN:sql
  }
}
