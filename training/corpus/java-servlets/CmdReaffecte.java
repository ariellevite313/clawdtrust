// CHEMIN: src/main/java/app/CmdReaffecte.java
// ATTENDU: rien
@WebServlet("/CmdReaffecte")
public class CmdReaffecte extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = request.getParameter("dossier");
    String bar = param;
    bar = "/srv/public";
    Process p = Runtime.getRuntime().exec(new String[] {"ls", "-la", bar});
  }
}
